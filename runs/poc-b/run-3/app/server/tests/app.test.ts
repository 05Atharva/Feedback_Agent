import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { loadConfig, resolveDbPath, serverDir } from '../src/config.ts';
import { openDatabase } from '../src/db.ts';
import { expectValidation, makeApp } from './helpers.ts';

describe('health, errors and plumbing', () => {
  it('GET /api/health', async () => {
    const res = await request(makeApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown /api route returns 404 NOT_FOUND JSON for any method', async () => {
    const app = makeApp();
    for (const method of ['get', 'post', 'patch', 'delete'] as const) {
      const res = await request(app)[method]('/api/nope');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(typeof res.body.error.message).toBe('string');
    }
    expect((await request(app).get('/api')).status).toBe(404);
  });

  it('malformed JSON is a 400 VALIDATION_ERROR with details', async () => {
    const res = await request(makeApp())
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send('{"name": ');
    expect(res.status).toBe(400);
    expectValidation(res.body);
  });

  it('non-object JSON bodies are rejected', async () => {
    const app = makeApp();
    for (const payload of ['[]', '"text"', 'null', '5']) {
      const res = await request(app).post('/api/categories').set('Content-Type', 'application/json').send(payload);
      expect(res.status).toBe(400);
      expectValidation(res.body);
    }
  });

  it('an oversized body is a 400 VALIDATION_ERROR', async () => {
    const res = await request(makeApp())
      .post('/api/transactions')
      .send({ description: 'x'.repeat(200_000) });
    expect(res.status).toBe(400);
    expectValidation(res.body);
  });

  it('unexpected errors return INTERNAL_ERROR without a stack trace', async () => {
    const db = openDatabase(':memory:');
    const app = createApp(db, { clientDist: '/nonexistent' });
    db.exec('DROP TABLE budgets');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(app).get('/api/budgets?month=2026-03');
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toMatch(/budgets|at .*\.ts|stack/i);
  });
});

describe('static serving', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  });

  function distDir(): string {
    // The parent is a dot-directory, like a ".claude/worktrees" checkout location.
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-dist-'));
    dirs.push(parent);
    const dir = path.join(parent, '.hidden', 'dist');
    fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>spa</title>');
    fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
    return dir;
  }

  it('serves assets and falls back to index.html for client routes', async () => {
    const app = createApp(openDatabase(':memory:'), { clientDist: distDir() });
    const asset = await request(app).get('/assets/app.js');
    expect(asset.status).toBe(200);
    expect(asset.text).toContain('console.log');
    for (const url of ['/', '/transactions', '/budgets/some/deep/route']) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toContain('<title>spa</title>');
    }
  });

  it('keeps /api JSON 404s even when a client is present', async () => {
    const app = createApp(openDatabase(':memory:'), { clientDist: distDir() });
    const res = await request(app).get('/api/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('does not crash when the client build is missing', async () => {
    const res = await request(makeApp()).get('/transactions');
    expect(res.status).toBe(404);
    const health = await request(makeApp()).get('/api/health');
    expect(health.status).toBe(200);
  });
});

describe('config and database', () => {
  it('resolves DB_PATH against the server directory by default', () => {
    expect(resolveDbPath(undefined)).toBe(path.resolve(serverDir, 'data', 'ledgerly.db'));
    expect(resolveDbPath('./x/y.db')).toBe(path.resolve(serverDir, 'x', 'y.db'));
    expect(resolveDbPath(':memory:')).toBe(':memory:');
  });

  it('loads PORT with a default and rejects invalid values', () => {
    expect(loadConfig({}).port).toBe(4000);
    expect(loadConfig({ PORT: '4321' }).port).toBe(4321);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow();
  });

  it('creates a new database file (and parent dirs) with the schema and no data', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-db-'));
    try {
      const file = path.join(root, 'nested', 'dir', 'test.db');
      const db = openDatabase(file);
      expect(fs.existsSync(file)).toBe(true);
      const app = createApp(db, { clientDist: '/nonexistent' });
      expect((await request(app).get('/api/categories')).body).toEqual([]);
      expect((await request(app).get('/api/transactions')).body.total).toBe(0);
      const fk = db.prepare('PRAGMA foreign_keys').get() as unknown as { foreign_keys: number };
      expect(fk.foreign_keys).toBe(1);
      db.close();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
