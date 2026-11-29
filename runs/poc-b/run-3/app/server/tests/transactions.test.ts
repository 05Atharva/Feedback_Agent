import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectValidation, makeFixture, type Fixture } from './helpers.ts';

let fx: Fixture;
beforeEach(async () => {
  fx = await makeFixture();
});

const valid = (f: Fixture, extra: Record<string, unknown> = {}) => ({
  type: 'expense',
  amountCents: 1250,
  categoryId: f.expenseCat,
  date: '2026-03-15',
  description: 'Coffee beans',
  ...extra,
});

describe('transactions CRUD', () => {
  it('creates a transaction with defaults', async () => {
    const res = await request(fx.app).post('/api/transactions').send(valid(fx, { description: '  Coffee  ' }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'expense', amountCents: 1250, categoryId: fx.expenseCat, date: '2026-03-15', description: 'Coffee', notes: null,
    });
    expect(res.body.id).toBeGreaterThan(0);
    expect(res.body.createdAt).toBeTruthy();
    const withNotes = await request(fx.app).post('/api/transactions').send(valid(fx, { notes: 'hello' }));
    expect(withNotes.body.notes).toBe('hello');
    const nullNotes = await request(fx.app).post('/api/transactions').send(valid(fx, { notes: null }));
    expect(nullNotes.body.notes).toBeNull();
  });

  it('ignores unknown fields', async () => {
    const res = await request(fx.app).post('/api/transactions').send(valid(fx, { bogus: 1, id: 99 }));
    expect(res.status).toBe(201);
    expect(res.body.id).not.toBe(99);
    expect(res.body.bogus).toBeUndefined();
  });

  it('validates every field of the create body', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ type: undefined }, 'type'],
      [{ type: 'transfer' }, 'type'],
      [{ amountCents: undefined }, 'amountCents'],
      [{ amountCents: 0 }, 'amountCents'],
      [{ amountCents: -5 }, 'amountCents'],
      [{ amountCents: 12.5 }, 'amountCents'],
      [{ amountCents: '100' }, 'amountCents'],
      [{ amountCents: 100_000_001 }, 'amountCents'],
      [{ categoryId: undefined }, 'categoryId'],
      [{ categoryId: '1' }, 'categoryId'],
      [{ categoryId: 0 }, 'categoryId'],
      [{ date: undefined }, 'date'],
      [{ date: '2026-02-30' }, 'date'],
      [{ date: '2026-13-01' }, 'date'],
      [{ date: '2026-3-1' }, 'date'],
      [{ date: '03/15/2026' }, 'date'],
      [{ date: 20260315 }, 'date'],
      [{ description: '' }, 'description'],
      [{ description: '   ' }, 'description'],
      [{ description: 'x'.repeat(121) }, 'description'],
      [{ notes: 'x'.repeat(501) }, 'notes'],
      [{ notes: 5 }, 'notes'],
    ];
    for (const [override, field] of cases) {
      const res = await request(fx.app).post('/api/transactions').send(valid(fx, override));
      expect(res.status, JSON.stringify(override)).toBe(400);
      expectValidation(res.body, field);
    }
  });

  it('accepts boundary values', async () => {
    for (const [amountCents, description, date] of [
      [1, 'x', '2024-02-29'],
      [100_000_000, 'x'.repeat(120), '2026-12-31'],
    ] as const) {
      const res = await request(fx.app).post('/api/transactions').send(valid(fx, { amountCents, description, date, notes: 'n'.repeat(500) }));
      expect(res.status).toBe(201);
    }
    expect((await request(fx.app).post('/api/transactions').send(valid(fx, { date: '2025-02-29' }))).status).toBe(400);
  });

  it('rejects category type mismatches and unknown categories on categoryId', async () => {
    const mismatch = await request(fx.app).post('/api/transactions').send(valid(fx, { categoryId: fx.incomeCat }));
    expect(mismatch.status).toBe(400);
    expectValidation(mismatch.body, 'categoryId');
    const missing = await request(fx.app).post('/api/transactions').send(valid(fx, { categoryId: 9999 }));
    expect(missing.status).toBe(400);
    expectValidation(missing.body, 'categoryId');
  });

  it('gets, patches and deletes', async () => {
    const created = await createTransaction(fx.app, valid(fx));
    const got = await request(fx.app).get(`/api/transactions/${created.id}`);
    expect(got.status).toBe(200);
    expect(got.body.description).toBe('Coffee beans');

    const patched = await request(fx.app).patch(`/api/transactions/${created.id}`).send({ amountCents: 999, notes: 'n' });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ amountCents: 999, notes: 'n', description: 'Coffee beans', date: '2026-03-15' });

    const cleared = await request(fx.app).patch(`/api/transactions/${created.id}`).send({ notes: null });
    expect(cleared.body.notes).toBeNull();

    const del = await request(fx.app).delete(`/api/transactions/${created.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await request(fx.app).get(`/api/transactions/${created.id}`)).status).toBe(404);
    expect((await request(fx.app).delete(`/api/transactions/${created.id}`)).status).toBe(404);
  });

  it('returns 404 for missing and non-numeric ids', async () => {
    for (const method of ['get', 'patch', 'delete'] as const) {
      for (const id of ['999', 'abc', '0']) {
        const res = await request(fx.app)[method](`/api/transactions/${id}`).send({});
        expect(res.status, `${method} ${id}`).toBe(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
      }
    }
  });

  it('validates the resulting record on PATCH', async () => {
    const created = await createTransaction(fx.app, valid(fx));
    const url = `/api/transactions/${created.id}`;

    const typeOnly = await request(fx.app).patch(url).send({ type: 'income' });
    expect(typeOnly.status).toBe(400);
    expectValidation(typeOnly.body, 'categoryId');

    const catOnly = await request(fx.app).patch(url).send({ categoryId: fx.incomeCat });
    expect(catOnly.status).toBe(400);
    expectValidation(catOnly.body, 'categoryId');

    const unknownCat = await request(fx.app).patch(url).send({ categoryId: 4242 });
    expect(unknownCat.status).toBe(400);
    expectValidation(unknownCat.body, 'categoryId');

    const both = await request(fx.app).patch(url).send({ type: 'income', categoryId: fx.incomeCat });
    expect(both.status).toBe(200);
    expect(both.body).toMatchObject({ type: 'income', categoryId: fx.incomeCat });

    const badFields = await request(fx.app).patch(url).send({ amountCents: 0, date: 'x', description: '' });
    expect(badFields.status).toBe(400);
    expect(badFields.body.error.details).toHaveLength(3);

    expect((await request(fx.app).get(url)).body.type).toBe('income');
  });

  it('updates updatedAt on patch', async () => {
    const created = await createTransaction(fx.app, valid(fx));
    await new Promise((r) => setTimeout(r, 5));
    const res = await request(fx.app).patch(`/api/transactions/${created.id}`).send({ amountCents: 5 });
    expect(res.body.createdAt).toBe(created.createdAt);
    expect(res.body.updatedAt >= created.updatedAt).toBe(true);
  });
});

describe('transactions list', () => {
  beforeEach(async () => {
    const other = await createCategory(fx.app, 'Dining', 'expense', '#f97316');
    const rows: Array<Record<string, unknown>> = [
      { type: 'expense', amountCents: 1000, categoryId: fx.expenseCat, date: '2026-03-01', description: 'Apples' },
      { type: 'expense', amountCents: 2500, categoryId: fx.expenseCat, date: '2026-03-10', description: 'Bread', notes: 'From the BAKERY' },
      { type: 'expense', amountCents: 2500, categoryId: other, date: '2026-03-10', description: 'Dinner 100% fun_time' },
      { type: 'income', amountCents: 500000, categoryId: fx.incomeCat, date: '2026-03-05', description: 'Pay' },
      { type: 'expense', amountCents: 300, categoryId: other, date: '2026-02-20', description: 'Snack' },
    ];
    for (const r of rows) await createTransaction(fx.app, r);
  });

  const descriptions = (res: { body: { data: Array<{ description: string }> } }) => res.body.data.map((t) => t.description);

  it('returns the paged envelope with default sort -date, ties by id desc', async () => {
    const res = await request(fx.app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(descriptions(res)).toEqual(['Dinner 100% fun_time', 'Bread', 'Pay', 'Apples', 'Snack']);
  });

  it('sorts by date and amount in both directions', async () => {
    expect(descriptions(await request(fx.app).get('/api/transactions?sort=date'))).toEqual([
      'Snack', 'Apples', 'Pay', 'Dinner 100% fun_time', 'Bread',
    ]);
    expect(descriptions(await request(fx.app).get('/api/transactions?sort=amount'))).toEqual([
      'Snack', 'Apples', 'Dinner 100% fun_time', 'Bread', 'Pay',
    ]);
    expect(descriptions(await request(fx.app).get('/api/transactions?sort=-amount'))).toEqual([
      'Pay', 'Dinner 100% fun_time', 'Bread', 'Apples', 'Snack',
    ]);
  });

  it('filters by type, category, dates and amounts (inclusive)', async () => {
    const byType = await request(fx.app).get('/api/transactions?type=income');
    expect(byType.body.total).toBe(1);
    const byCat = await request(fx.app).get(`/api/transactions?categoryId=${fx.expenseCat}`);
    expect(descriptions(byCat).sort()).toEqual(['Apples', 'Bread']);
    const byDate = await request(fx.app).get('/api/transactions?from=2026-03-05&to=2026-03-10');
    expect(byDate.body.total).toBe(3);
    const single = await request(fx.app).get('/api/transactions?from=2026-03-10&to=2026-03-10');
    expect(single.body.total).toBe(2);
    const byAmount = await request(fx.app).get('/api/transactions?minAmount=1000&maxAmount=2500');
    expect(byAmount.body.total).toBe(3);
    const combined = await request(fx.app).get(`/api/transactions?type=expense&categoryId=${fx.expenseCat}&minAmount=2000`);
    expect(descriptions(combined)).toEqual(['Bread']);
  });

  it('searches description or notes case-insensitively, treating wildcards literally', async () => {
    expect(descriptions(await request(fx.app).get('/api/transactions?q=APPLE'))).toEqual(['Apples']);
    expect(descriptions(await request(fx.app).get('/api/transactions?q=bakery'))).toEqual(['Bread']);
    expect(descriptions(await request(fx.app).get('/api/transactions?q=100%25'))).toEqual(['Dinner 100% fun_time']);
    expect(descriptions(await request(fx.app).get('/api/transactions?q=n_t'))).toEqual(['Dinner 100% fun_time']);
    expect((await request(fx.app).get('/api/transactions?q=%25')).body.total).toBe(1);
    expect((await request(fx.app).get('/api/transactions?q=zzz')).body.total).toBe(0);
  });

  it('paginates and reports total ignoring pagination', async () => {
    const p1 = await request(fx.app).get('/api/transactions?pageSize=2&page=1');
    expect(p1.body).toMatchObject({ page: 1, pageSize: 2, total: 5 });
    expect(p1.body.data).toHaveLength(2);
    const p3 = await request(fx.app).get('/api/transactions?pageSize=2&page=3');
    expect(p3.body.data).toHaveLength(1);
    const beyond = await request(fx.app).get('/api/transactions?pageSize=2&page=99');
    expect(beyond.status).toBe(200);
    expect(beyond.body).toEqual({ data: [], page: 99, pageSize: 2, total: 5 });
    const filteredTotal = await request(fx.app).get('/api/transactions?type=expense&pageSize=1');
    expect(filteredTotal.body.total).toBe(4);
  });

  it('rejects invalid query values with 400 VALIDATION_ERROR', async () => {
    const cases: Array<[string, string]> = [
      ['type=transfer', 'type'],
      ['categoryId=abc', 'categoryId'],
      ['categoryId=1.5', 'categoryId'],
      ['categoryId=0', 'categoryId'],
      ['from=2026-02-30', 'from'],
      ['to=nope', 'to'],
      ['from=2026-03-10&to=2026-03-01', 'from'],
      ['minAmount=-1', 'minAmount'],
      ['maxAmount=1.5', 'maxAmount'],
      ['minAmount=10&maxAmount=5', 'minAmount'],
      ['sort=price', 'sort'],
      ['page=0', 'page'],
      ['page=abc', 'page'],
      ['pageSize=0', 'pageSize'],
      ['pageSize=101', 'pageSize'],
      ['pageSize=1.5', 'pageSize'],
      ['type=expense&type=income', 'type'],
    ];
    for (const [qs, field] of cases) {
      const res = await request(fx.app).get(`/api/transactions?${qs}`);
      expect(res.status, qs).toBe(400);
      expectValidation(res.body, field);
    }
    expect((await request(fx.app).get('/api/transactions?pageSize=100')).status).toBe(200);
  });
});

describe('transactions CSV export', () => {
  it('returns the exact header and 2-decimal amounts, with the same filters and sort', async () => {
    await createTransaction(fx.app, valid(fx, { amountCents: 1250, description: 'Plain', date: '2026-03-02' }));
    await createTransaction(fx.app, valid(fx, { amountCents: 5, description: 'Tiny', date: '2026-03-03' }));
    await createTransaction(fx.app, valid(fx, { amountCents: 100_000_000, description: 'Big', date: '2026-03-04' }));
    const res = await request(fx.app).get('/api/transactions/export.csv?sort=date');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    const lines = res.text.split(/\r?\n/);
    expect(lines[0]).toBe('id,date,type,category,description,amount,notes');
    expect(lines.slice(1, 4)).toEqual([
      '1,2026-03-02,expense,Groceries,Plain,12.50,',
      '2,2026-03-03,expense,Groceries,Tiny,0.05,',
      '3,2026-03-04,expense,Groceries,Big,1000000.00,',
    ]);
    expect(lines[4]).toBe('');

    const filtered = await request(fx.app).get('/api/transactions/export.csv?q=tiny');
    expect(filtered.text.trim().split(/\r?\n/)).toHaveLength(2);
  });

  it('quotes fields containing commas, quotes and newlines (RFC 4180)', async () => {
    const cat = await createCategory(fx.app, 'Fun, "games"', 'expense');
    await createTransaction(fx.app, valid(fx, {
      categoryId: cat, description: 'Dinner, with "friends"', notes: 'line1\nline2',
    }));
    const res = await request(fx.app).get('/api/transactions/export.csv');
    expect(res.text).toContain('"Fun, ""games"""');
    expect(res.text).toContain('"Dinner, with ""friends"""');
    expect(res.text).toContain('"line1\nline2"');
  });

  it('returns only the header when nothing matches, is not shadowed by /:id, and validates filters', async () => {
    const empty = await request(fx.app).get('/api/transactions/export.csv');
    expect(empty.status).toBe(200);
    expect(empty.text.trim()).toBe('id,date,type,category,description,amount,notes');
    const bad = await request(fx.app).get('/api/transactions/export.csv?from=2026-03-10&to=2026-03-01');
    expect(bad.status).toBe(400);
    expectValidation(bad.body);
  });
});
