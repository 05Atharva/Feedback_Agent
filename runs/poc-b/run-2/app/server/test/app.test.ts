import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { DEFAULT_DB_PATH, openDatabase, resolveDbPath } from '../src/db';
import { makeApp } from './helpers';

describe('app basics', () => {
  it('GET /api/health', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown /api routes return a JSON 404 in the error format', async () => {
    const { app } = makeApp();
    for (const [method, url] of [
      ['get', '/api/nope'],
      ['get', '/api'],
      ['post', '/api/categories/1/extra'],
      ['put', '/api/categories'],
    ] as const) {
      const res = await request(app)[method](url);
      expect(res.status, url).toBe(404);
      expect(res.headers['content-type']).toMatch(/json/);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(typeof res.body.error.message).toBe('string');
    }
  });

  it('malformed JSON is a 400 VALIDATION_ERROR with details', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('oversized bodies are rejected as validation errors', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/transactions')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ description: 'x'.repeat(200_000) }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('non-JSON content types leave the body empty and fail validation', async () => {
    const { app } = makeApp();
    const res = await request(app).post('/api/categories').set('Content-Type', 'text/plain').send('hello');
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('unexpected errors become 500 without leaking internals', async () => {
    const db = openDatabase(':memory:');
    const app = createApp(db, { clientDir: '/nonexistent', quiet: true });
    db.exec('DROP TABLE categories');
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: expect.any(String) } });
    expect(JSON.stringify(res.body)).not.toMatch(/no such table|at .*\.ts|stack/i);
  });

  it('enforces foreign keys', () => {
    const db = openDatabase(':memory:');
    const row = db.prepare('PRAGMA foreign_keys').get() as unknown as { foreign_keys: number };
    expect(row.foreign_keys).toBe(1);
    expect(() =>
      db
        .prepare(
          "INSERT INTO transactions (type, amount_cents, category_id, date, description, created_at, updated_at) VALUES ('expense', 1, 42, '2026-01-01', 'x', 'a', 'b')",
        )
        .run(),
    ).toThrow();
  });
});

describe('database setup', () => {
  it('creates a new file with the schema and no rows, in nested directories', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-db-'));
    const file = path.join(dir, 'nested', 'x.db');
    const db = openDatabase(file);
    expect(fs.existsSync(file)).toBe(true);
    for (const t of ['categories', 'transactions', 'budgets']) {
      const row = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as unknown as { n: number };
      expect(row.n).toBe(0);
    }
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('resolves DB_PATH', () => {
    expect(resolveDbPath({})).toBe(DEFAULT_DB_PATH);
    expect(resolveDbPath({ DB_PATH: '  ' })).toBe(DEFAULT_DB_PATH);
    expect(resolveDbPath({ DB_PATH: ':memory:' })).toBe(':memory:');
    expect(resolveDbPath({ DB_PATH: 'rel/x.db' })).toBe(path.resolve('rel/x.db'));
  });
});

describe('static client serving', () => {
  const makeClient = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-client-'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><body>SPA</body></html>');
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
    return dir;
  };

  it('serves static files and falls back to index.html for unknown GET paths', async () => {
    const dir = makeClient();
    const app = createApp(openDatabase(':memory:'), { clientDir: dir, quiet: true });
    const js = await request(app).get('/assets/app.js');
    expect(js.status).toBe(200);
    expect(js.text).toBe('console.log(1)');
    for (const url of ['/', '/transactions', '/budgets/deep/link']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(200);
      expect(res.text).toContain('SPA');
    }
    const post = await request(app).post('/transactions').send({});
    expect(post.status).toBe(404);
    expect(post.body.error.code).toBe('NOT_FOUND');
    const api = await request(app).get('/api/unknown');
    expect(api.status).toBe(404);
    expect(api.body.error.code).toBe('NOT_FOUND');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('responds gracefully when the client is not built', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/');
    expect(res.status).toBe(503);
    expect(res.text).toMatch(/not been built/);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('exposes an express app', () => {
    expect(typeof express).toBe('function');
  });
});

describe('static client serving from a dot-directory', () => {
  it('serves index.html when the client path contains a dot segment, 404s for missing assets', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-dot-'));
    const dir = path.join(base, '.hidden', 'dist');
    fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><body>DOT-SPA</body></html>');
    fs.writeFileSync(path.join(dir, 'assets', 'a.js'), 'x=1');
    const app = createApp(openDatabase(':memory:'), { clientDir: dir, quiet: true });
    for (const url of ['/', '/transactions', '/budgets?x=1']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('DOT-SPA');
    }
    expect((await request(app).get('/assets/a.js')).status).toBe(200);
    const missing = await request(app).get('/assets/doesnotexist.js');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    fs.rmSync(base, { recursive: true, force: true });
  });
});
