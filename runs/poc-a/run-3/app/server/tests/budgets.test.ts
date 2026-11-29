import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, addTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
let groceries: { id: number };
let rent: { id: number };
let salary: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  groceries = await addCategory(ctx.app, { name: 'Groceries', color: '#22C55E' });
  rent = await addCategory(ctx.app, { name: 'Rent', color: '#6366f1' });
  salary = await addCategory(ctx.app, { name: 'Salary', type: 'income' });
});

const createBudget = (categoryId: number, month = '2026-03', limitCents = 80000) =>
  request(ctx.app).post('/api/budgets').send({ categoryId, month, limitCents });

describe('POST /api/budgets', () => {
  it('creates a budget', async () => {
    const res = await createBudget(groceries.id);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, categoryId: groceries.id, month: '2026-03', limitCents: 80000 });
    expect(typeof res.body.createdAt).toBe('string');
    expect(res.body).not.toHaveProperty('spentCents');
  });

  it('rejects an income category (field categoryId)', async () => {
    expectError(await createBudget(salary.id), 400, 'VALIDATION_ERROR', 'categoryId');
  });

  it('rejects a missing category (field categoryId)', async () => {
    expectError(await createBudget(9999), 400, 'VALIDATION_ERROR', 'categoryId');
  });

  it.each([
    ['empty body', {}, ['categoryId', 'month', 'limitCents']],
    ['bad month', { month: '2026-13' }, ['month']],
    ['month with day', { month: '2026-03-01' }, ['month']],
    ['zero limit', { limitCents: 0 }, ['limitCents']],
    ['float limit', { limitCents: 10.5 }, ['limitCents']],
    ['string limit', { limitCents: '500' }, ['limitCents']],
    ['huge limit', { limitCents: 100000001 }, ['limitCents']],
    ['string categoryId', { categoryId: 'abc' }, ['categoryId']],
  ])('rejects %s', async (label, override, fields) => {
    const body = label === 'empty body' ? {} : { categoryId: groceries.id, month: '2026-03', limitCents: 100, ...override };
    const res = await request(ctx.app).post('/api/budgets').send(body);
    expectError(res, 400, 'VALIDATION_ERROR');
    const got = res.body.error.details.map((d: { field: string }) => d.field);
    for (const f of fields) expect(got).toContain(f);
  });

  it('returns 409 CONFLICT for a duplicate category and month, but allows another month', async () => {
    await createBudget(groceries.id, '2026-03');
    expectError(await createBudget(groceries.id, '2026-03', 5), 409, 'CONFLICT');
    expect((await createBudget(groceries.id, '2026-04')).status).toBe(201);
    expect((await createBudget(rent.id, '2026-03')).status).toBe(201);
  });
});

describe('GET /api/budgets', () => {
  it('requires a valid month', async () => {
    expectError(await request(ctx.app).get('/api/budgets'), 400, 'VALIDATION_ERROR', 'month');
    expectError(await request(ctx.app).get('/api/budgets?month='), 400, 'VALIDATION_ERROR', 'month');
    expectError(await request(ctx.app).get('/api/budgets?month=2026-13'), 400, 'VALIDATION_ERROR', 'month');
    expectError(await request(ctx.app).get('/api/budgets?month=March'), 400, 'VALIDATION_ERROR', 'month');
  });

  it('returns an empty array when the month has no budgets', async () => {
    const res = await request(ctx.app).get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('computes spent, remaining and percentUsed for the month only, from expense transactions only', async () => {
    await createBudget(groceries.id, '2026-03', 80000);
    await addTransaction(ctx.app, groceries.id, { amountCents: 40000, date: '2026-03-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 20000, date: '2026-03-31' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 99999, date: '2026-02-28' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 99999, date: '2026-04-01' });
    await addTransaction(ctx.app, rent.id, { amountCents: 99999, date: '2026-03-15' });
    const res = await request(ctx.app).get('/api/budgets?month=2026-03');
    expect(res.body).toEqual([
      {
        id: 1,
        categoryId: groceries.id,
        month: '2026-03',
        limitCents: 80000,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        categoryName: 'Groceries',
        categoryColor: '#22c55e',
        spentCents: 60000,
        remainingCents: 20000,
        percentUsed: 75,
      },
    ]);
  });

  it('reports negative remaining and percentages above 100 when over budget', async () => {
    await createBudget(groceries.id, '2026-03', 10000);
    await addTransaction(ctx.app, groceries.id, { amountCents: 15050, date: '2026-03-02' });
    const [b] = (await request(ctx.app).get('/api/budgets?month=2026-03')).body;
    expect(b).toMatchObject({ spentCents: 15050, remainingCents: -5050, percentUsed: 150.5 });
  });

  it('rounds percentUsed to one decimal and shows zero spending as 0', async () => {
    await createBudget(groceries.id, '2026-03', 30000);
    await createBudget(rent.id, '2026-03', 30000);
    await addTransaction(ctx.app, groceries.id, { amountCents: 10000, date: '2026-03-02' });
    const body = (await request(ctx.app).get('/api/budgets?month=2026-03')).body;
    expect(body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Groceries', 'Rent']);
    expect(body[0].percentUsed).toBe(33.3);
    expect(body[1]).toMatchObject({ spentCents: 0, remainingCents: 30000, percentUsed: 0 });
  });

  it('sorts by category name case-insensitively', async () => {
    const apple = await addCategory(ctx.app, { name: 'apple' });
    const zed = await addCategory(ctx.app, { name: 'Zed' });
    await createBudget(zed.id);
    await createBudget(groceries.id);
    await createBudget(apple.id);
    const names = (await request(ctx.app).get('/api/budgets?month=2026-03')).body.map((b: { categoryName: string }) => b.categoryName);
    expect(names).toEqual(['apple', 'Groceries', 'Zed']);
  });

  it('only returns budgets of the requested month', async () => {
    await createBudget(groceries.id, '2026-03');
    await createBudget(groceries.id, '2026-04');
    expect((await request(ctx.app).get('/api/budgets?month=2026-04')).body).toHaveLength(1);
    expect((await request(ctx.app).get('/api/budgets?month=2026-05')).body).toHaveLength(0);
  });
});

describe('PATCH /api/budgets/:id', () => {
  it('updates the limit', async () => {
    const b = (await createBudget(groceries.id)).body;
    const res = await request(ctx.app).patch(`/api/budgets/${b.id}`).send({ limitCents: 12345, month: '2030-01' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: b.id, limitCents: 12345, month: '2026-03', categoryId: groceries.id });
  });

  it('validates limitCents', async () => {
    const b = (await createBudget(groceries.id)).body;
    for (const body of [{}, { limitCents: 0 }, { limitCents: 1.5 }, { limitCents: '5' }, { limitCents: null }]) {
      expectError(await request(ctx.app).patch(`/api/budgets/${b.id}`).send(body), 400, 'VALIDATION_ERROR', 'limitCents');
    }
  });

  it('returns 404 for unknown and non-numeric ids', async () => {
    expectError(await request(ctx.app).patch('/api/budgets/42').send({ limitCents: 5 }), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).patch('/api/budgets/abc').send({ limitCents: 5 }), 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/budgets/:id', () => {
  it('deletes with 204 then 404', async () => {
    const b = (await createBudget(groceries.id)).body;
    const res = await request(ctx.app).delete(`/api/budgets/${b.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await request(ctx.app).delete(`/api/budgets/${b.id}`), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).delete('/api/budgets/-1'), 404, 'NOT_FOUND');
    expect((await request(ctx.app).get('/api/budgets?month=2026-03')).body).toEqual([]);
  });
});
