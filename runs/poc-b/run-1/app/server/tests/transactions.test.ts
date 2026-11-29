import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, expectValidationField, makeCategory, makeTransaction } from './helpers.js';

const valid = (categoryId: number, extra: Record<string, unknown> = {}) => ({
  type: 'expense',
  amountCents: 1250,
  categoryId,
  date: '2026-03-10',
  description: 'Lunch',
  ...extra,
});

describe('transactions CRUD', () => {
  it('creates a transaction with defaults', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const res = await request(app)
      .post('/api/transactions')
      .send({ ...valid(c.id), description: '  Lunch  ', unknown: 1 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 1,
      type: 'expense',
      amountCents: 1250,
      categoryId: c.id,
      date: '2026-03-10',
      description: 'Lunch',
      notes: null,
    });
    expect(res.body.unknown).toBeUndefined();
    expect(res.body.createdAt).toBeTruthy();
  });

  it('stores notes and treats whitespace-only notes as null', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const withNotes = await request(app).post('/api/transactions').send(valid(c.id, { notes: 'hello' }));
    expect(withNotes.body.notes).toBe('hello');
    const blank = await request(app).post('/api/transactions').send(valid(c.id, { notes: '  ' }));
    expect(blank.body.notes).toBeNull();
    const explicitNull = await request(app).post('/api/transactions').send(valid(c.id, { notes: null }));
    expect(explicitNull.body.notes).toBeNull();
  });

  it.each([
    ['missing fields', {}, ['type', 'amountCents', 'categoryId', 'date', 'description']],
    ['float amount', { amountCents: 12.5 }, ['amountCents']],
    ['string amount', { amountCents: '1250' }, ['amountCents']],
    ['boolean amount', { amountCents: true }, ['amountCents']],
    ['zero amount', { amountCents: 0 }, ['amountCents']],
    ['negative amount', { amountCents: -5 }, ['amountCents']],
    ['too-large amount', { amountCents: 100000001 }, ['amountCents']],
    ['string categoryId', { categoryId: '1' }, ['categoryId']],
    ['float categoryId', { categoryId: 1.5 }, ['categoryId']],
    ['bad type', { type: 'transfer' }, ['type']],
    ['impossible date', { date: '2026-02-30' }, ['date']],
    ['month 13', { date: '2026-13-01' }, ['date']],
    ['non-leap Feb 29', { date: '2027-02-29' }, ['date']],
    ['wrong date format', { date: '10/03/2026' }, ['date']],
    ['datetime', { date: '2026-03-10T00:00:00Z' }, ['date']],
    ['empty description', { description: '  ' }, ['description']],
    ['long description', { description: 'x'.repeat(121) }, ['description']],
    ['long notes', { notes: 'x'.repeat(501) }, ['notes']],
    ['numeric notes', { notes: 5 }, ['notes']],
  ])('rejects %s', async (_label, override, fields) => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const body = _label === 'missing fields' ? {} : valid(c.id, override);
    const res = await request(app).post('/api/transactions').send(body);
    expect(res.status).toBe(400);
    for (const f of fields) expectValidationField(res.body, f);
  });

  it('accepts boundary values', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    for (const body of [
      valid(c.id, { amountCents: 1 }),
      valid(c.id, { amountCents: 100000000 }),
      valid(c.id, { date: '2028-02-29' }),
      valid(c.id, { description: 'x'.repeat(120), notes: 'n'.repeat(500) }),
    ]) {
      expect((await request(app).post('/api/transactions').send(body)).status).toBe(201);
    }
  });

  it('rejects a category of another type and a non-existent category', async () => {
    const { app } = createTestContext();
    const income = await makeCategory(app, { name: 'Pay', type: 'income' });
    const mismatch = await request(app).post('/api/transactions').send(valid(income.id));
    expect(mismatch.status).toBe(400);
    expectValidationField(mismatch.body, 'categoryId');
    const missing = await request(app).post('/api/transactions').send(valid(999));
    expect(missing.status).toBe(400);
    expectValidationField(missing.body, 'categoryId');
  });

  it('gets, 404s on missing and non-numeric ids', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const t = await makeTransaction(app, c.id);
    expect((await request(app).get(`/api/transactions/${t.id}`)).body.id).toBe(t.id);
    expect((await request(app).get('/api/transactions/999')).status).toBe(404);
    const bad = await request(app).get('/api/transactions/abc');
    expect(bad.status).toBe(404);
    expect(bad.body.error.code).toBe('NOT_FOUND');
  });

  it('patches a subset of fields', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const t = await makeTransaction(app, c.id, { notes: 'old' });
    const res = await request(app)
      .patch(`/api/transactions/${t.id}`)
      .send({ amountCents: 999, description: 'New', notes: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amountCents: 999, description: 'New', notes: null, date: '2026-03-10' });
    const noop = await request(app).patch(`/api/transactions/${t.id}`).send({});
    expect(noop.status).toBe(200);
    expect(noop.body.amountCents).toBe(999);
  });

  it('validates the resulting record on PATCH', async () => {
    const { app } = createTestContext();
    const expense = await makeCategory(app);
    const income = await makeCategory(app, { name: 'Pay', type: 'income' });
    const t = await makeTransaction(app, expense.id);

    const typeOnly = await request(app).patch(`/api/transactions/${t.id}`).send({ type: 'income' });
    expect(typeOnly.status).toBe(400);
    expectValidationField(typeOnly.body, 'categoryId');

    const catOnly = await request(app).patch(`/api/transactions/${t.id}`).send({ categoryId: income.id });
    expect(catOnly.status).toBe(400);
    expectValidationField(catOnly.body, 'categoryId');

    const both = await request(app)
      .patch(`/api/transactions/${t.id}`)
      .send({ type: 'income', categoryId: income.id });
    expect(both.status).toBe(200);
    expect(both.body).toMatchObject({ type: 'income', categoryId: income.id });

    const missingCat = await request(app).patch(`/api/transactions/${t.id}`).send({ categoryId: 999 });
    expect(missingCat.status).toBe(400);

    const badField = await request(app).patch(`/api/transactions/${t.id}`).send({ amountCents: 1.5, date: 'x' });
    expect(badField.status).toBe(400);
    expectValidationField(badField.body, 'amountCents');
    expectValidationField(badField.body, 'date');

    expect((await request(app).patch('/api/transactions/999').send({ amountCents: 5 })).status).toBe(404);
    expect((await request(app).patch('/api/transactions/abc').send({})).status).toBe(404);
  });

  it('deletes with 204 then 404', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const t = await makeTransaction(app, c.id);
    const del = await request(app).delete(`/api/transactions/${t.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await request(app).delete(`/api/transactions/${t.id}`)).status).toBe(404);
    expect((await request(app).delete('/api/transactions/abc')).status).toBe(404);
    expect((await request(app).get(`/api/transactions/${t.id}`)).status).toBe(404);
  });
});

describe('transactions list', () => {
  async function seed() {
    const ctx = createTestContext();
    const food = await makeCategory(ctx.app, { name: 'Food' });
    const fun = await makeCategory(ctx.app, { name: 'Fun' });
    const pay = await makeCategory(ctx.app, { name: 'Pay', type: 'income' });
    const rows = [
      { c: food.id, date: '2026-03-01', amountCents: 1000, description: 'Pizza Place', notes: 'with friends' },
      { c: food.id, date: '2026-03-15', amountCents: 5000, description: 'Groceries', notes: null },
      { c: fun.id, date: '2026-03-15', amountCents: 5000, description: 'Cinema', notes: '100% fun_time' },
      { c: fun.id, date: '2026-04-02', amountCents: 2500, description: 'Concert', notes: null },
    ];
    for (const r of rows) {
      await makeTransaction(ctx.app, r.c, {
        date: r.date,
        amountCents: r.amountCents,
        description: r.description,
        notes: r.notes,
      });
    }
    await makeTransaction(ctx.app, pay.id, {
      type: 'income',
      date: '2026-03-20',
      amountCents: 300000,
      description: 'Salary',
    });
    return { ...ctx, food, fun, pay };
  }

  const descriptions = (res: request.Response): string[] =>
    res.body.data.map((t: { description: string }) => t.description);

  it('returns an empty page on an empty database', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [], page: 1, pageSize: 20, total: 0 });
  });

  it('defaults to -date with id-descending tiebreak', async () => {
    const { app } = await seed();
    const res = await request(app).get('/api/transactions');
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(descriptions(res)).toEqual(['Concert', 'Salary', 'Cinema', 'Groceries', 'Pizza Place']);
  });

  it('supports every sort with id-descending ties', async () => {
    const { app } = await seed();
    expect(descriptions(await request(app).get('/api/transactions?sort=date'))).toEqual([
      'Pizza Place',
      'Cinema',
      'Groceries',
      'Salary',
      'Concert',
    ]);
    expect(descriptions(await request(app).get('/api/transactions?sort=amount'))).toEqual([
      'Pizza Place',
      'Concert',
      'Cinema',
      'Groceries',
      'Salary',
    ]);
    expect(descriptions(await request(app).get('/api/transactions?sort=-amount'))).toEqual([
      'Salary',
      'Cinema',
      'Groceries',
      'Concert',
      'Pizza Place',
    ]);
    expect(descriptions(await request(app).get('/api/transactions?sort=-date'))[0]).toBe('Concert');
  });

  it('filters by type, category, dates (inclusive) and amounts (inclusive)', async () => {
    const { app, food, pay } = await seed();
    expect((await request(app).get('/api/transactions?type=income')).body.total).toBe(1);
    expect(descriptions(await request(app).get(`/api/transactions?categoryId=${food.id}`))).toEqual([
      'Groceries',
      'Pizza Place',
    ]);
    expect((await request(app).get(`/api/transactions?categoryId=${pay.id}&type=expense`)).body.total).toBe(0);
    expect((await request(app).get('/api/transactions?from=2026-03-15&to=2026-03-15')).body.total).toBe(2);
    expect((await request(app).get('/api/transactions?from=2026-03-16')).body.total).toBe(2);
    expect((await request(app).get('/api/transactions?to=2026-03-01')).body.total).toBe(1);
    expect((await request(app).get('/api/transactions?minAmount=5000&maxAmount=5000')).body.total).toBe(2);
    expect((await request(app).get('/api/transactions?minAmount=2501')).body.total).toBe(3);
    expect((await request(app).get('/api/transactions?maxAmount=2500')).body.total).toBe(2);
  });

  it('searches description or notes case-insensitively and treats wildcards literally', async () => {
    const { app } = await seed();
    expect(descriptions(await request(app).get('/api/transactions?q=PIZZA'))).toEqual(['Pizza Place']);
    expect(descriptions(await request(app).get('/api/transactions?q=friends'))).toEqual(['Pizza Place']);
    expect(descriptions(await request(app).get('/api/transactions?q=100%25'))).toEqual(['Cinema']);
    expect(descriptions(await request(app).get('/api/transactions?q=fun_t'))).toEqual(['Cinema']);
    expect((await request(app).get('/api/transactions?q=%25')).body.total).toBe(1);
    expect((await request(app).get('/api/transactions?q=zzz')).body.total).toBe(0);
    expect((await request(app).get('/api/transactions?q=')).body.total).toBe(5);
  });

  it('combines filters', async () => {
    const { app, fun } = await seed();
    const res = await request(app).get(
      `/api/transactions?categoryId=${fun.id}&from=2026-03-01&to=2026-03-31&q=cin&sort=-amount`,
    );
    expect(descriptions(res)).toEqual(['Cinema']);
  });

  it('paginates and reports the full total', async () => {
    const { app } = await seed();
    const p1 = await request(app).get('/api/transactions?pageSize=2&page=1');
    const p2 = await request(app).get('/api/transactions?pageSize=2&page=2');
    const p3 = await request(app).get('/api/transactions?pageSize=2&page=3');
    expect(descriptions(p1)).toEqual(['Concert', 'Salary']);
    expect(descriptions(p2)).toEqual(['Cinema', 'Groceries']);
    expect(descriptions(p3)).toEqual(['Pizza Place']);
    expect(p3.body).toMatchObject({ page: 3, pageSize: 2, total: 5 });
    const beyond = await request(app).get('/api/transactions?pageSize=2&page=4');
    expect(beyond.status).toBe(200);
    expect(beyond.body).toEqual({ data: [], page: 4, pageSize: 2, total: 5 });
    const huge = await request(app).get('/api/transactions?page=9007199254740991&pageSize=100');
    expect(huge.status).toBe(200);
    expect(huge.body.data).toEqual([]);
    expect((await request(app).get('/api/transactions?pageSize=100')).body.pageSize).toBe(100);
  });

  it.each([
    'type=bogus',
    'categoryId=abc',
    'categoryId=0',
    'categoryId=1.5',
    'from=2026-02-30',
    'to=nope',
    'from=2026-04-01&to=2026-03-01',
    'minAmount=-1',
    'minAmount=1.5',
    'maxAmount=abc',
    'minAmount=10&maxAmount=5',
    'sort=amountDesc',
    'sort=%2Bdate',
    'page=0',
    'page=-1',
    'page=abc',
    'pageSize=0',
    'pageSize=101',
    'pageSize=2.5',
    'type=expense&type=income',
  ])('rejects invalid query %s', async (qs) => {
    const { app } = createTestContext();
    const res = await request(app).get(`/api/transactions?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('transactions CSV export', () => {
  it('has the exact header and routes before /:id', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/transactions/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.text.split('\n')[0]).toBe('id,date,type,category,description,amount,notes');
    expect(res.text.trim().split('\n')).toHaveLength(1);
  });

  it('exports rows with 2-decimal amounts and RFC 4180 quoting', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app, { name: 'Food, Drink' });
    await makeTransaction(app, c.id, {
      date: '2026-03-01',
      amountCents: 1250,
      description: 'Say "hi", friend',
      notes: 'line1\nline2',
    });
    await makeTransaction(app, c.id, { date: '2026-03-02', amountCents: 5, description: 'Plain' });
    await makeTransaction(app, c.id, { date: '2026-03-03', amountCents: 100000000, description: 'Big' });
    const res = await request(app).get('/api/transactions/export.csv?sort=date');
    const expected = [
      'id,date,type,category,description,amount,notes',
      '1,2026-03-01,expense,"Food, Drink","Say ""hi"", friend",12.50,"line1\nline2"',
      '2,2026-03-02,expense,"Food, Drink",Plain,0.05,',
      '3,2026-03-03,expense,"Food, Drink",Big,1000000.00,',
    ].join('\n');
    expect(res.text).toBe(`${expected}\n`);
    expect(res.headers['content-disposition']).toMatch(/attachment/);
  });

  it('applies the same filters and sort, ignoring pagination', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const pay = await makeCategory(app, { name: 'Pay', type: 'income' });
    for (let i = 1; i <= 25; i++) {
      await makeTransaction(app, c.id, {
        date: `2026-03-${String(i).padStart(2, '0')}`,
        amountCents: i * 100,
        description: `Item ${i}`,
      });
    }
    await makeTransaction(app, pay.id, { type: 'income', description: 'Wage', amountCents: 999 });
    const all = await request(app).get('/api/transactions/export.csv?type=expense&page=2&pageSize=5');
    expect(all.text.trim().split('\n')).toHaveLength(26);
    const sorted = await request(app).get('/api/transactions/export.csv?type=expense&sort=amount&q=item%202');
    const lines = sorted.text.trim().split('\n');
    expect(lines[1]).toContain('Item 2,2.00');
    expect(lines).toHaveLength(1 + 7); // Item 2, 20..25
    const ranged = await request(app).get('/api/transactions/export.csv?from=2026-03-24&to=2026-03-25&sort=-date');
    expect(ranged.text.trim().split('\n').slice(1).map((l) => l.split(',')[1])).toEqual([
      '2026-03-25',
      '2026-03-24',
    ]);
  });

  it('rejects invalid filters', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/transactions/export.csv?from=2026-05-01&to=2026-01-01');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
