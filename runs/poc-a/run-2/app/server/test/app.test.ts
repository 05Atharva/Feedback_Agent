import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { DEFAULT_DB_PATH, openDatabase, resolveDbPath } from '../src/db/connection.js';
import { expectError, makeContext } from './helpers.js';

describe('health and error handling', () => {
  const ctx = makeContext();

  it('GET /api/health', async () => {
    const res = await ctx.api.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns 404 JSON for unknown /api routes of any method', async () => {
    for (const res of [
      await ctx.api.get('/api/nope'),
      await ctx.api.post('/api/categories/1/extra').send({}),
      await ctx.api.delete('/api/health'),
      await ctx.api.get('/api'),
    ]) {
      expectError(res, 404, 'NOT_FOUND');
      expect(res.headers['content-type']).toMatch(/json/);
    }
  });

  it('returns 400 VALIDATION_ERROR with details for malformed JSON', async () => {
    const res = await ctx.api
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send('{"name": "oops",');
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(error.details?.length).toBeGreaterThan(0);
  });

  it('returns 400 for malformed JSON on PATCH too', async () => {
    const res = await ctx.api.patch('/api/transactions/1').set('Content-Type', 'application/json').send('not json');
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 400 for a JSON scalar body', async () => {
    const res = await ctx.api.post('/api/categories').set('Content-Type', 'application/json').send('"text"');
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 400 for an oversized body', async () => {
    const res = await ctx.api
      .post('/api/categories')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ name: 'x'.repeat(200_000) }));
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('hides internals on unexpected errors (500 INTERNAL_ERROR)', async () => {
    const logged: unknown[] = [];
    const broken = makeContext({ logError: (e) => logged.push(e) });
    broken.db.close();
    const res = await broken.api.get('/api/categories');
    const error = expectError(res, 500, 'INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toMatch(/stack|node:sqlite|at /);
    expect(error.message).toBe('Internal server error');
    expect(logged).toHaveLength(1);
  });

  it('enforces foreign keys at the database level', () => {
    const db = openDatabase(':memory:');
    expect(() =>
      db
        .prepare(
          "INSERT INTO transactions (type, amountCents, categoryId, date, description, createdAt, updatedAt) VALUES ('expense', 1, 99, '2026-01-01', 'x', 'a', 'b')",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/i);
  });
});

describe('database setup', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'ledgerly-db-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it('creates parent directories and an empty schema for a new file', () => {
    const file = path.join(tmp, 'nested', 'dir', 'test.db');
    const db = openDatabase(file);
    const count = db.prepare('SELECT COUNT(*) AS n FROM categories').get() as unknown as { n: number };
    expect(count.n).toBe(0);
    db.close();
    // re-opening an existing file is fine and keeps data
    const again = openDatabase(file);
    again.prepare("INSERT INTO categories (name, type, color, createdAt, updatedAt) VALUES ('A','expense','#000000','x','x')").run();
    again.close();
    const third = openDatabase(file);
    expect((third.prepare('SELECT COUNT(*) AS n FROM categories').get() as unknown as { n: number }).n).toBe(1);
    third.close();
  });

  it('resolves DB_PATH', () => {
    expect(resolveDbPath(undefined)).toBe(DEFAULT_DB_PATH);
    expect(resolveDbPath('  ')).toBe(DEFAULT_DB_PATH);
    expect(DEFAULT_DB_PATH.replaceAll('\\', '/')).toMatch(/server\/data\/ledgerly\.db$/);
    expect(resolveDbPath(':memory:')).toBe(':memory:');
    expect(resolveDbPath('rel/x.db')).toBe(path.resolve('rel/x.db'));
  });

  it('rejects category type changes and duplicate names at the SQL level', () => {
    const db = openDatabase(':memory:');
    db.prepare("INSERT INTO categories (name, type, color, createdAt, updatedAt) VALUES ('A','expense','#000000','x','x')").run();
    expect(() => db.prepare("UPDATE categories SET type = 'income'").run()).toThrow(/immutable/);
    expect(() =>
      db.prepare("INSERT INTO categories (name, type, color, createdAt, updatedAt) VALUES ('a','expense','#000000','x','x')").run(),
    ).toThrow(/UNIQUE/);
    expect(() =>
      db.prepare("INSERT INTO categories (name, type, color, createdAt, updatedAt) VALUES ('b','expense','#00000G','x','x')").run(),
    ).toThrow(/CHECK/);
  });
});

describe('static SPA serving', () => {
  const dist = mkdtempSync(path.join(tmpdir(), 'ledgerly-dist-'));
  mkdirSync(path.join(dist, 'assets'));
  writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>Ledgerly SPA</title>');
  writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
  afterAll(() => rmSync(dist, { recursive: true, force: true }));

  const api = request(createApp(openDatabase(':memory:'), { staticDir: dist }));

  it('serves index.html at / and for unknown client routes', async () => {
    for (const p of ['/', '/transactions', '/budgets/some/deep/path']) {
      const res = await api.get(p);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/html/);
      expect(res.text).toContain('Ledgerly SPA');
    }
  });

  it('serves static assets', async () => {
    const res = await api.get('/assets/app.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  it('keeps /api JSON (no SPA fallback) for unknown API routes and still serves the API', async () => {
    expectError(await api.get('/api/unknown'), 404, 'NOT_FOUND');
    expect((await api.get('/api/health')).body).toEqual({ status: 'ok' });
  });

  it('does not fall back for non-GET requests', async () => {
    const res = await api.post('/transactions').send({});
    expect(res.status).toBe(404);
  });
});

describe('without a built client', () => {
  it('still serves the API and answers 404 for other paths', async () => {
    const ctx = makeContext({ staticDir: path.join(tmpdir(), 'ledgerly-missing-dist') });
    expect((await ctx.api.get('/api/health')).status).toBe(200);
    expect((await ctx.api.get('/some/page')).status).toBe(404);
  });
});
