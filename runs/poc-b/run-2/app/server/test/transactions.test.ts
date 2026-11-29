import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { csvField, formatAmount } from '../src/routes/transactions';
import { expectValidation, makeApp, mkCategory, mkTx } from './helpers';
import type { TestCtx } from './helpers';

describe('transactions API: create/read/update/delete', () => {
  let ctx: TestCtx;
  let exp: { id: number };
  let inc: { id: number };
  beforeEach(async () => {
    ctx = makeApp();
    exp = await mkCategory(ctx.app, { name: 'Food' });
    inc = await mkCategory(ctx.app, { name: 'Salary', type: 'income' });
  });

  it('creates a transaction with default null notes and trimmed description', async () => {
    const res = await request(ctx.app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 1250, categoryId: exp.id, date: '2026-03-15', description: '  Lunch  ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'expense',
      amountCents: 1250,
      categoryId: exp.id,
      date: '2026-03-15',
      description: 'Lunch',
      notes: null,
    });
    expect(res.body.createdAt).toBeTruthy();
  });

  it('stores notes and ignores unknown fields', async () => {
    const res = await request(ctx.app)
      .post('/api/transactions')
      .send({ type: 'income', amountCents: 5, categoryId: inc.id, date: '2024-02-29', description: 'x', notes: 'hi', id: 99, foo: 1 });
    expect(res.status).toBe(201);
    expect(res.body.notes).toBe('hi');
    expect(res.body.id).not.toBe(99);
    expect(res.body.foo).toBeUndefined();
  });

  it.each([
    [{ amountCents: 0 }, 'amountCents'],
    [{ amountCents: -5 }, 'amountCents'],
    [{ amountCents: 12.5 }, 'amountCents'],
    [{ amountCents: '100' }, 'amountCents'],
    [{ amountCents: 100000001 }, 'amountCents'],
    [{ date: '2026-02-30' }, 'date'],
    [{ date: '2026-13-01' }, 'date'],
    [{ date: '2026-3-5' }, 'date'],
    [{ date: '2025-02-29' }, 'date'],
    [{ date: 20260315 }, 'date'],
    [{ description: '' }, 'description'],
    [{ description: '   ' }, 'description'],
    [{ description: 'x'.repeat(121) }, 'description'],
    [{ notes: 'n'.repeat(501) }, 'notes'],
    [{ notes: 5 }, 'notes'],
    [{ type: 'transfer' }, 'type'],
    [{ categoryId: 'abc' }, 'categoryId'],
    [{ categoryId: 0 }, 'categoryId'],
  ])('rejects invalid override %j', async (override, field) => {
    const res = await request(ctx.app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 100, categoryId: exp.id, date: '2026-03-15', description: 'ok', ...override });
    expect(res.status).toBe(400);
    expectValidation(res.body, field);
  });

  it('accepts boundary values', async () => {
    for (const amountCents of [1, 100000000]) {
      const res = await request(ctx.app)
        .post('/api/transactions')
        .send({ type: 'expense', amountCents, categoryId: exp.id, date: '2024-02-29', description: 'd'.repeat(120), notes: 'n'.repeat(500) });
      expect(res.status).toBe(201);
    }
  });

  it('reports every invalid field at once', async () => {
    const res = await request(ctx.app).post('/api/transactions').send({});
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['type', 'amountCents', 'categoryId', 'date', 'description']));
  });

  it('rejects non-existent and mismatched categories on categoryId', async () => {
    const missing = await request(ctx.app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 100, categoryId: 9999, date: '2026-03-15', description: 'ok' });
    expect(missing.status).toBe(400);
    expectValidation(missing.body, 'categoryId');
    const mismatch = await request(ctx.app)
      .post('/api/transactions')
      .send({ type: 'expense', amountCents: 100, categoryId: inc.id, date: '2026-03-15', description: 'ok' });
    expect(mismatch.status).toBe(400);
    expectValidation(mismatch.body, 'categoryId');
  });

  it('gets by id and 404s on unknown/non-numeric ids', async () => {
    const t = await mkTx(ctx.app, exp.id);
    const ok = await request(ctx.app).get(`/api/transactions/${t.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.id).toBe(t.id);
    expect((await request(ctx.app).get('/api/transactions/9999')).status).toBe(404);
    const nan = await request(ctx.app).get('/api/transactions/abc');
    expect(nan.status).toBe(404);
    expect(nan.body.error.code).toBe('NOT_FOUND');
  });

  it('patches a subset of fields', async () => {
    const t = await mkTx(ctx.app, exp.id, { notes: 'old' });
    const res = await request(ctx.app)
      .patch(`/api/transactions/${t.id}`)
      .send({ amountCents: 999, description: ' Dinner ', notes: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amountCents: 999, description: 'Dinner', notes: null, date: '2026-03-15' });
  });

  it('validates the resulting record on patch', async () => {
    const t = await mkTx(ctx.app, exp.id);
    const typeOnly = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ type: 'income' });
    expect(typeOnly.status).toBe(400);
    expectValidation(typeOnly.body, 'categoryId');
    const both = await request(ctx.app)
      .patch(`/api/transactions/${t.id}`)
      .send({ type: 'income', categoryId: inc.id });
    expect(both.status).toBe(200);
    expect(both.body.type).toBe('income');
    const catOnly = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ categoryId: exp.id });
    expect(catOnly.status).toBe(400);
    const badDate = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ date: '2026-02-30' });
    expect(badDate.status).toBe(400);
    expectValidation(badDate.body, 'date');
    const badAmount = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ amountCents: 0 });
    expect(badAmount.status).toBe(400);
    const noCat = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ categoryId: 424242 });
    expect(noCat.status).toBe(400);
    expect((await request(ctx.app).patch('/api/transactions/9999').send({ amountCents: 5 })).status).toBe(404);
    expect((await request(ctx.app).patch('/api/transactions/abc').send({})).status).toBe(404);
  });

  it('deletes transactions', async () => {
    const t = await mkTx(ctx.app, exp.id);
    const del = await request(ctx.app).delete(`/api/transactions/${t.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await request(ctx.app).delete(`/api/transactions/${t.id}`)).status).toBe(404);
    expect((await request(ctx.app).get(`/api/transactions/${t.id}`)).status).toBe(404);
    expect((await request(ctx.app).delete('/api/transactions/abc')).status).toBe(404);
  });
});

describe('transactions API: list, filters, sorting, pagination', () => {
  let ctx: TestCtx;
  let food: { id: number };
  let rent: { id: number };
  let pay: { id: number };
  beforeEach(async () => {
    ctx = makeApp();
    food = await mkCategory(ctx.app, { name: 'Food' });
    rent = await mkCategory(ctx.app, { name: 'Rent' });
    pay = await mkCategory(ctx.app, { name: 'Pay', type: 'income' });
    await mkTx(ctx.app, food.id, { date: '2026-03-01', amountCents: 500, description: 'Coffee' });
    await mkTx(ctx.app, food.id, { date: '2026-03-10', amountCents: 2500, description: 'Dinner', notes: 'With ALICE' });
    await mkTx(ctx.app, rent.id, { date: '2026-03-10', amountCents: 90000, description: 'March rent' });
    await mkTx(ctx.app, pay.id, { type: 'income', date: '2026-03-31', amountCents: 300000, description: 'Salary 100%' });
    await mkTx(ctx.app, food.id, { date: '2026-04-02', amountCents: 500, description: 'Coffee again' });
  });

  const list = async (qs = '') => (await request(ctx.app).get(`/api/transactions${qs}`)).body;

  it('returns the paged envelope with defaults sorted by -date, id desc', async () => {
    const res = await request(ctx.app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(res.body.data.map((t: { id: number }) => t.id)).toEqual([5, 4, 3, 2, 1]);
  });

  it('sorts by date, amount and -amount with id-desc tie-break', async () => {
    const ids = (b: { data: { id: number }[] }) => b.data.map((t) => t.id);
    expect(ids(await list('?sort=date'))).toEqual([1, 3, 2, 4, 5]);
    expect(ids(await list('?sort=-date'))).toEqual([5, 4, 3, 2, 1]);
    expect(ids(await list('?sort=amount'))).toEqual([5, 1, 2, 3, 4]);
    expect(ids(await list('?sort=-amount'))).toEqual([4, 3, 2, 5, 1]);
  });

  it('filters by type, category, date range (inclusive) and amount bounds', async () => {
    expect((await list('?type=income')).total).toBe(1);
    expect((await list(`?categoryId=${food.id}`)).total).toBe(3);
    expect((await list('?from=2026-03-10&to=2026-03-31')).total).toBe(3);
    expect((await list('?from=2026-03-10&to=2026-03-10')).total).toBe(2);
    expect((await list('?minAmount=2500&maxAmount=90000')).total).toBe(2);
    expect((await list('?minAmount=500&maxAmount=500')).total).toBe(2);
    expect((await list(`?type=expense&categoryId=${food.id}&from=2026-04-01`)).total).toBe(1);
  });

  it('searches description or notes case-insensitively and treats wildcards literally', async () => {
    expect((await list('?q=COFFEE')).total).toBe(2);
    expect((await list('?q=alice')).total).toBe(1);
    expect((await list('?q=100%25')).total).toBe(1);
    expect((await list('?q=%25')).total).toBe(1);
    expect((await list('?q=_')).total).toBe(0);
    expect((await list('?q=zzz')).total).toBe(0);
  });

  it('paginates and reports total ignoring pagination', async () => {
    const p1 = await list('?pageSize=2&page=1');
    expect(p1.data).toHaveLength(2);
    expect(p1).toMatchObject({ page: 1, pageSize: 2, total: 5 });
    const p3 = await list('?pageSize=2&page=3');
    expect(p3.data.map((t: { id: number }) => t.id)).toEqual([1]);
    const beyond = await list('?pageSize=2&page=10');
    expect(beyond.data).toEqual([]);
    expect(beyond.total).toBe(5);
  });

  it.each([
    'type=bogus',
    'categoryId=abc',
    'categoryId=0',
    'from=2026-02-30',
    'to=nope',
    'from=2026-04-01&to=2026-03-01',
    'sort=name',
    'pageSize=0',
    'pageSize=101',
    'pageSize=abc',
    'page=0',
    'page=-1',
    'minAmount=x',
    'maxAmount=1.5',
    'minAmount=10&maxAmount=5',
    'type=a&type=b',
  ])('rejects invalid query %s', async (qs) => {
    const res = await request(ctx.app).get(`/api/transactions?${qs}`);
    expect(res.status).toBe(400);
    expectValidation(res.body);
  });
});

describe('transactions CSV export', () => {
  it('exports with the exact header, 2-decimal amounts and RFC 4180 quoting', async () => {
    const ctx = makeApp();
    const cat = await mkCategory(ctx.app, { name: 'Food, Drink' });
    await mkTx(ctx.app, cat.id, { description: 'Say "hi", friend', amountCents: 1250, notes: 'line1\nline2', date: '2026-03-02' });
    await mkTx(ctx.app, cat.id, { description: 'Plain', amountCents: 5, date: '2026-03-03' });
    const res = await request(ctx.app).get('/api/transactions/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    const lines = res.text.split('\n');
    expect(lines[0]).toBe('id,date,type,category,description,amount,notes');
    expect(lines[1]).toBe('2,2026-03-03,expense,"Food, Drink",Plain,0.05,');
    expect(res.text).toContain('1,2026-03-02,expense,"Food, Drink","Say ""hi"", friend",12.50,"line1\nline2"');
  });

  it('applies filters and sort, ignores pagination, and header-only when empty', async () => {
    const ctx = makeApp();
    const cat = await mkCategory(ctx.app);
    for (let i = 1; i <= 25; i++) await mkTx(ctx.app, cat.id, { amountCents: i * 100, date: `2026-03-${String(i).padStart(2, '0')}` });
    const all = await request(ctx.app).get('/api/transactions/export.csv?pageSize=5&page=2&sort=amount');
    const rows = all.text.trim().split('\n');
    expect(rows).toHaveLength(26);
    expect(rows[1]).toContain(',1.00,');
    const filtered = await request(ctx.app).get('/api/transactions/export.csv?minAmount=2400');
    expect(filtered.text.trim().split('\n')).toHaveLength(3);
    const none = await request(ctx.app).get('/api/transactions/export.csv?type=income');
    expect(none.status).toBe(200);
    expect(none.text.trim()).toBe('id,date,type,category,description,amount,notes');
    const bad = await request(ctx.app).get('/api/transactions/export.csv?from=bad');
    expect(bad.status).toBe(400);
  });

  it('csv helpers', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('a"b')).toBe('"a""b"');
    expect(csvField('a\rb')).toBe('"a\rb"');
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(7)).toBe('0.07');
    expect(formatAmount(100)).toBe('1.00');
    expect(formatAmount(123456)).toBe('1234.56');
  });
});
