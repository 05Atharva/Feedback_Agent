import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { setup } from './helpers.js';

describe('health and generic behaviour', () => {
  it('GET /api/health returns ok', async () => {
    const { api } = setup();
    const res = await api.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('returns a JSON 404 for unknown /api routes', async () => {
    const { api } = setup();
    const res = await api.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const { api } = setup();
    const res = await api.post('/api/categories').set('Content-Type', 'application/json').send('{"name": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it.each([['[1,2]'], ['"text"'], ['null']])('rejects a non-object body %s', async (raw) => {
    const { api } = setup();
    const res = await api.post('/api/categories').set('Content-Type', 'application/json').send(raw);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('rejects a PATCH body that is an array', async () => {
    const { api } = setup();
    const created = await api.post('/api/categories').send({ name: 'A', type: 'expense', color: '#000000' });
    const res = await api.patch(`/api/categories/${created.body.id}`).send([1]);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('body');
  });

  it('never leaks stack traces on internal errors', async () => {
    const db = openDatabase(':memory:');
    const api = request(createApp(db));
    db.exec('DROP TABLE categories');
    const res = await api.get('/api/categories');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.(ts|js)|categories/);
  });
});

describe('static client and SPA fallback', () => {
  it('serves index.html for unknown non-API GET routes and static files', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-dist-'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<html>spa</html>');
    fs.writeFileSync(path.join(dir, 'app.js'), 'console.log(1)');
    try {
      const { api } = setup({ clientDist: dir });
      const deep = await api.get('/transactions/anything');
      expect(deep.status).toBe(200);
      expect(deep.text).toContain('spa');
      expect((await api.get('/app.js')).status).toBe(200);
      expect((await api.get('/api/nope')).body.error.code).toBe('NOT_FOUND');
      expect((await api.get('/api/health')).body.status).toBe('ok');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not crash and returns 404 when the client build is missing', async () => {
    const { api } = setup({ clientDist: path.join(os.tmpdir(), 'ledgerly-missing-dist') });
    const res = await api.get('/');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect((await api.post('/something')).status).toBe(404);
  });
});
