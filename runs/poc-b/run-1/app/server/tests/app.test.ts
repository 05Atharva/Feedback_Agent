import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { resolveDbPath, resolvePort } from '../src/config.js';
import { createTestContext } from './helpers.js';

describe('health and error handling', () => {
  it('GET /api/health returns ok', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown /api route returns 404 NOT_FOUND envelope', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('unsupported method on a known resource is 404 NOT_FOUND', async () => {
    const { app } = createTestContext();
    const res = await request(app).put('/api/categories');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('malformed JSON is a 400 VALIDATION_ERROR with details', async () => {
    const { app } = createTestContext();
    const res = await request(app)
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send('{"name": "x",');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('a JSON array or primitive body is rejected', async () => {
    const { app } = createTestContext();
    const arr = await request(app).post('/api/categories').send([1, 2]);
    expect(arr.status).toBe(400);
    expect(arr.body.error.details[0].field).toBe('body');
    const prim = await request(app)
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send('"hello"');
    expect(prim.status).toBe(400);
  });

  it('a missing body is a 400 with per-field details', async () => {
    const { app } = createTestContext();
    const res = await request(app).post('/api/transactions');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('an oversized body is a 400 VALIDATION_ERROR', async () => {
    const { app } = createTestContext();
    const res = await request(app)
      .post('/api/categories')
      .send({ name: 'x'.repeat(200_000), type: 'expense', color: '#000000' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('unexpected errors become 500 INTERNAL_ERROR without leaking details', async () => {
    const { app, db } = createTestContext();
    db.exec('DROP TABLE budgets');
    const res = await request(app).get('/api/budgets?month=2026-03');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/budgets|stack|at /i);
  });
});

describe('static client serving', () => {
  it('serves the SPA index for unknown non-api GET paths and static files', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'ledgerly-dist-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<html><body>spa-shell</body></html>');
    writeFileSync(join(dist, 'assets', 'app.js'), 'console.log(1)');
    const { app } = createTestContext(dist);

    const deep = await request(app).get('/transactions/anything');
    expect(deep.status).toBe(200);
    expect(deep.text).toContain('spa-shell');
    const root = await request(app).get('/');
    expect(root.text).toContain('spa-shell');
    const asset = await request(app).get('/assets/app.js');
    expect(asset.text).toBe('console.log(1)');
    const api = await request(app).get('/api/nope');
    expect(api.status).toBe(404);
    expect(api.body.error.code).toBe('NOT_FOUND');
    const post = await request(app).post('/whatever');
    expect(post.status).toBe(404);
  });

  it('still starts and answers the API when the client is not built', async () => {
    const { app } = createTestContext(join(tmpdir(), 'ledgerly-missing-dist'));
    expect((await request(app).get('/api/health')).status).toBe(200);
    const res = await request(app).get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('database and config', () => {
  it('creates a new DB file with schema and no data, creating parent dirs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ledgerly-db-'));
    const file = join(dir, 'nested', 'dir', 'test.db');
    const db = openDatabase(file);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => (r as { name: string }).name)
      .sort();
    expect(tables).toEqual(['budgets', 'categories', 'transactions']);
    expect((db.prepare('SELECT COUNT(*) AS n FROM categories').get() as { n: number }).n).toBe(0);
    expect((db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys).toBe(1);
    db.close();
    const again = createApp({ db: openDatabase(file), quiet: true });
    expect(again).toBeTruthy();
  });

  it('resolves DB_PATH and PORT from the environment with defaults', () => {
    expect(resolveDbPath({}).replace(/\\/g, '/')).toMatch(/server\/data\/ledgerly\.db$/);
    expect(resolveDbPath({ DB_PATH: ':memory:' })).toBe(':memory:');
    expect(resolveDbPath({ DB_PATH: join(tmpdir(), 'x.db') })).toBe(join(tmpdir(), 'x.db'));
    expect(resolvePort({})).toBe(4000);
    expect(resolvePort({ PORT: '4123' })).toBe(4123);
    expect(resolvePort({ PORT: 'abc' })).toBe(4000);
  });

  it('enforces foreign keys at the database level', () => {
    const { db } = createTestContext();
    expect(() =>
      db
        .prepare(
          "INSERT INTO transactions (type, amount_cents, category_id, date, description, created_at, updated_at) VALUES ('expense', 100, 999, '2026-01-01', 'x', 'a', 'b')",
        )
        .run(),
    ).toThrow();
  });
});
