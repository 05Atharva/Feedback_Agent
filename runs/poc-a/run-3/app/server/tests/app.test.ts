import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';
import { errorHandler } from '../src/middleware/error.js';
import { expectError, makeContext } from './helpers.js';

describe('health and unknown routes', () => {
  it('GET /api/health', async () => {
    const { app } = makeContext();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it.each([
    ['get', '/api/nope'],
    ['get', '/api/categories/1/extra'],
    ['post', '/api/unknown'],
    ['put', '/api/categories/1'],
    ['delete', '/api/health'],
    ['get', '/api'],
  ] as const)('%s %s returns a JSON 404', async (method, url) => {
    const { app } = makeContext();
    const res = await request(app)[method](url);
    expectError(res, 404, 'NOT_FOUND');
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  it('returns a JSON 404 for non-api paths when no client build exists', async () => {
    const { app } = makeContext(path.join(os.tmpdir(), 'ledgerly-missing-dist'));
    expectError(await request(app).get('/transactions'), 404, 'NOT_FOUND');
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});

describe('malformed requests', () => {
  it('returns 400 VALIDATION_ERROR for malformed JSON on every write endpoint', async () => {
    const { app } = makeContext();
    for (const [method, url] of [
      ['post', '/api/categories'],
      ['post', '/api/transactions'],
      ['post', '/api/budgets'],
      ['patch', '/api/categories/1'],
    ] as const) {
      const res = await request(app)[method](url).set('Content-Type', 'application/json').send('{bad json');
      expectError(res, 400, 'VALIDATION_ERROR');
      expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|at .*\.js/);
    }
  });

  it('returns 400 for an oversized body', async () => {
    const { app } = makeContext();
    const res = await request(app).post('/api/categories').send({ name: 'x'.repeat(200_000), type: 'expense', color: '#000000' });
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it.each(['/api/categories/%zz', '/api/transactions/%E0%A4%A', '/api/budgets/%', '/api/%zz'])('maps malformed percent-encoding in %s to 404', async (url) => {
    const { app } = makeContext();
    const res = await request(app).get(url);
    expectError(res, 404, 'NOT_FOUND');
  });

  it('treats a missing body as an empty object', async () => {
    const { app } = makeContext();
    expectError(await request(app).post('/api/categories'), 400, 'VALIDATION_ERROR', 'name');
  });
});

describe('internal errors', () => {
  it('maps unexpected errors to 500 INTERNAL_ERROR without leaking details', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('secret database path /var/db');
    });
    app.use(errorHandler);
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
    expect(res.text).not.toMatch(/secret|stack|\.ts/);
  });

  it('maps a closed database to 500', async () => {
    const { app, db } = makeContext();
    db.close();
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });
});

describe('database', () => {
  it('enforces foreign keys', () => {
    const { db } = makeContext();
    expect(() =>
      db
        .prepare(
          "INSERT INTO transactions (type, amount_cents, category_id, date, description, created_at, updated_at) VALUES ('expense', 1, 999, '2026-01-01', 'x', 'a', 'b')",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
  });

  it('creates a missing file and parent directory with the schema and no data', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-db-'));
    try {
      const file = path.join(dir, 'nested', 'test.db');
      const db = openDatabase(file);
      expect(fs.existsSync(file)).toBe(true);
      for (const table of ['categories', 'transactions', 'budgets']) {
        expect((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n).toBe(0);
      }
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('static client serving', () => {
  let dist: string;
  beforeAll(() => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-dist-'));
    fs.mkdirSync(path.join(dist, 'assets'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>Ledgerly</title>');
    fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
  });
  afterAll(() => {
    fs.rmSync(dist, { recursive: true, force: true });
  });

  it('serves static assets, the SPA fallback, and keeps /api working', async () => {
    const app = createApp(openDatabase(':memory:'), { clientDist: dist });
    const asset = await request(app).get('/assets/app.js');
    expect(asset.status).toBe(200);
    expect(asset.text).toContain('console.log');
    for (const url of ['/', '/transactions', '/budgets', '/some/deep/route']) {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toContain('<title>Ledgerly</title>');
    }
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
    expectError(await request(app).get('/api/nope'), 404, 'NOT_FOUND');
    expectError(await request(app).post('/transactions'), 404, 'NOT_FOUND');
  });
});
