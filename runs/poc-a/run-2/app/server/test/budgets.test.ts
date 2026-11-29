import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
let food: { id: number };
let salary: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  food = await createCategory(ctx, 'Food', 'expense');
  salary = await createCategory(ctx, 'Salary', 'income');
});

const fields = (e: { details?: unknown[] }) => (e.details as { field: string }[]).map((d) => d.field);

describe('POST /api/budgets', () => {
  it('creates a budget', async () => {
    const res = await ctx.api
      .post('/api/budgets')
      .send({ categoryId: food.id, month: '2026-03', limitCents: 50000, extra: 1 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ categoryId: food.id, month: '2026-03', limitCents: 50000 });
    expect(res.body.id).toBeGreaterThan(0);
    expect(res.body).not.toHaveProperty('extra');
  });

  it('rejects an income category with details field categoryId', async () => {
    const res = await ctx.api.post('/api/budgets').send({ categoryId: salary.id, month: '2026-03', limitCents: 100 });
    expect(fields(expectError(res, 400, 'VALIDATION_ERROR'))).toEqual(['categoryId']);
  });

  it('rejects a non-existent category', async () => {
    const res = await ctx.api.post('/api/budgets').send({ categoryId: 999, month: '2026-03', limitCents: 100 });
    expect(fields(expectError(res, 400, 'VALIDATION_ERROR'))).toEqual(['categoryId']);
  });

  it.each([
    ['month 13', { month: '2026-13' }, 'month'],
    ['month 00', { month: '2026-00' }, 'month'],
    ['full date', { month: '2026-03-01' }, 'month'],
    ['missing month', { month: undefined }, 'month'],
    ['zero limit', { limitCents: 0 }, 'limitCents'],
    ['float limit', { limitCents: 10.5 }, 'limitCents'],
    ['string limit', { limitCents: '100' }, 'limitCents'],
    ['huge limit', { limitCents: 100000001 }, 'limitCents'],
  ])('rejects %s', async (_l, overrides, field) => {
    const res = await ctx.api
      .post('/api/budgets')
      .send({ categoryId: food.id, month: '2026-03', limitCents: 100, ...overrides });
    expect(fields(expectError(res, 400, 'VALIDATION_ERROR'))).toContain(field);
  });

  it('returns 409 CONFLICT for a duplicate category+month, but allows another month', async () => {
    const body = { categoryId: food.id, month: '2026-03', limitCents: 100 };
    await ctx.api.post('/api/budgets').send(body);
    expectError(await ctx.api.post('/api/budgets').send(body), 409, 'CONFLICT');
    expect((await ctx.api.post('/api/budgets').send({ ...body, month: '2026-04' })).status).toBe(201);
  });
});

describe('PATCH/DELETE /api/budgets/:id', () => {
  it('updates the limit', async () => {
    const b = (await ctx.api.post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 100 })).body;
    const res = await ctx.api.patch(`/api/budgets/${b.id}`).send({ limitCents: 999, month: '2030-01' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: b.id, limitCents: 999, month: '2026-03' });
  });

  it('validates the limit and 404s for unknown ids', async () => {
    const b = (await ctx.api.post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 100 })).body;
    expectError(await ctx.api.patch(`/api/budgets/${b.id}`).send({}), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.patch(`/api/budgets/${b.id}`).send({ limitCents: -1 }), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.patch('/api/budgets/9999').send({ limitCents: 5 }), 404, 'NOT_FOUND');
    expectError(await ctx.api.patch('/api/budgets/abc').send({ limitCents: 5 }), 404, 'NOT_FOUND');
  });

  it('deletes with 204 then 404', async () => {
    const b = (await ctx.api.post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 100 })).body;
    const res = await ctx.api.delete(`/api/budgets/${b.id}`);
    expect(res.status).toBe(204);
    expectError(await ctx.api.delete(`/api/budgets/${b.id}`), 404, 'NOT_FOUND');
  });
});

describe('GET /api/budgets', () => {
  it('requires a valid month', async () => {
    expectError(await ctx.api.get('/api/budgets'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/budgets?month=2026-13'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/budgets?month=March'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/budgets?month='), 400, 'VALIDATION_ERROR');
  });

  it('returns [] for a month without budgets', async () => {
    const res = await ctx.api.get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('computes progress from expense transactions within the month, sorted by category name', async () => {
    const zeta = await createCategory(ctx, 'zeta', 'expense', '#112233');
    const alpha = await createCategory(ctx, 'Alpha', 'expense', '#445566');
    await ctx.api.post('/api/budgets').send({ categoryId: zeta.id, month: '2026-03', limitCents: 10000 });
    await ctx.api.post('/api/budgets').send({ categoryId: alpha.id, month: '2026-03', limitCents: 30000 });
    await ctx.api.post('/api/budgets').send({ categoryId: alpha.id, month: '2026-04', limitCents: 1000 });

    await createTransaction(ctx, alpha.id, { date: '2026-03-01', amountCents: 10000 });
    await createTransaction(ctx, alpha.id, { date: '2026-03-31', amountCents: 5001 });
    await createTransaction(ctx, alpha.id, { date: '2026-02-28', amountCents: 7777 }); // other month
    await createTransaction(ctx, alpha.id, { date: '2026-04-01', amountCents: 123 }); // other month
    await createTransaction(ctx, zeta.id, { date: '2026-03-10', amountCents: 12000 }); // over budget

    const res = await ctx.api.get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Alpha', 'zeta']);
    expect(res.body[0]).toMatchObject({
      categoryId: alpha.id,
      categoryName: 'Alpha',
      categoryColor: '#445566',
      month: '2026-03',
      limitCents: 30000,
      spentCents: 15001,
      remainingCents: 14999,
      percentUsed: 50,
    });
    expect(res.body[1]).toMatchObject({ spentCents: 12000, remainingCents: -2000, percentUsed: 120 });
  });

  it('rounds percentUsed to one decimal and reports zero spend', async () => {
    const other = await createCategory(ctx, 'Other', 'expense');
    await ctx.api.post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 30000 });
    await ctx.api.post('/api/budgets').send({ categoryId: other.id, month: '2026-03', limitCents: 5000 });
    await createTransaction(ctx, food.id, { date: '2026-03-02', amountCents: 10000 });
    const res = await ctx.api.get('/api/budgets?month=2026-03');
    const byName = Object.fromEntries(res.body.map((b: { categoryName: string }) => [b.categoryName, b]));
    expect(byName.Food.percentUsed).toBe(33.3);
    expect(byName.Other).toMatchObject({ spentCents: 0, remainingCents: 5000, percentUsed: 0 });
  });
});
