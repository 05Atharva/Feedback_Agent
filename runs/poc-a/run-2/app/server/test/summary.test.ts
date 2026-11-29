import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectError, makeContext, type TestContext } from './helpers.js';
import { monthRange } from '../src/repositories/summary.js';

let ctx: TestContext;
let groceries: { id: number };
let fun: { id: number };
let salary: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  groceries = await createCategory(ctx, 'Groceries', 'expense', '#22c55e');
  fun = await createCategory(ctx, 'Fun', 'expense', '#ec4899');
  salary = await createCategory(ctx, 'Salary', 'income', '#16a34a');
});

describe('GET /api/summary', () => {
  it('requires a valid month', async () => {
    expectError(await ctx.api.get('/api/summary'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/summary?month=2026-00'), 400, 'VALIDATION_ERROR');
  });

  it('returns zeros and empty lists for an empty month', async () => {
    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      month: '2026-03',
      incomeCents: 0,
      expenseCents: 0,
      netCents: 0,
      byCategory: [],
      budgets: [],
    });
  });

  it('computes totals, net, category breakdown and budgets for the month only', async () => {
    await createTransaction(ctx, salary.id, { type: 'income', date: '2026-03-01', amountCents: 500000 });
    await createTransaction(ctx, groceries.id, { date: '2026-03-05', amountCents: 60000 });
    await createTransaction(ctx, groceries.id, { date: '2026-03-31', amountCents: 5000 });
    await createTransaction(ctx, fun.id, { date: '2026-03-10', amountCents: 65000 });
    await createTransaction(ctx, fun.id, { date: '2026-04-01', amountCents: 999 });
    await createTransaction(ctx, salary.id, { type: 'income', date: '2026-02-28', amountCents: 111 });
    const budget = (await ctx.api.post('/api/budgets').send({ categoryId: groceries.id, month: '2026-03', limitCents: 80000 })).body;

    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.incomeCents).toBe(500000);
    expect(res.body.expenseCents).toBe(130000);
    expect(res.body.netCents).toBe(370000);
    // equal totals break ties by name: Fun before Groceries
    expect(res.body.byCategory).toEqual([
      { categoryId: fun.id, name: 'Fun', color: '#ec4899', totalCents: 65000 },
      { categoryId: groceries.id, name: 'Groceries', color: '#22c55e', totalCents: 65000 },
    ]);
    expect(res.body.budgets).toEqual([
      { budgetId: budget.id, categoryId: groceries.id, limitCents: 80000, spentCents: 65000, percentUsed: 81.3 },
    ]);
  });

  it('sorts byCategory by total descending and excludes income categories', async () => {
    await createTransaction(ctx, groceries.id, { date: '2026-03-05', amountCents: 100 });
    await createTransaction(ctx, fun.id, { date: '2026-03-05', amountCents: 900 });
    await createTransaction(ctx, salary.id, { type: 'income', date: '2026-03-05', amountCents: 5000 });
    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.body.byCategory.map((c: { name: string }) => c.name)).toEqual(['Fun', 'Groceries']);
  });

  it('allows a negative net', async () => {
    await createTransaction(ctx, fun.id, { date: '2026-03-05', amountCents: 900 });
    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.body.netCents).toBe(-900);
  });
});

describe('GET /api/summary/trend', () => {
  it('requires end and validates months', async () => {
    expectError(await ctx.api.get('/api/summary/trend'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/summary/trend?end=2026-13'), 400, 'VALIDATION_ERROR');
    for (const months of ['0', '25', 'abc', '-1', '1.5']) {
      expectError(await ctx.api.get(`/api/summary/trend?end=2026-03&months=${months}`), 400, 'VALIDATION_ERROR');
    }
  });

  it('defaults to 6 zero-filled months, oldest first, crossing the year boundary', async () => {
    const res = await ctx.api.get('/api/summary/trend?end=2026-02');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'].map((month) => ({
        month,
        incomeCents: 0,
        expenseCents: 0,
      })),
    );
  });

  it('aggregates income and expenses per month and ignores months outside the window', async () => {
    await createTransaction(ctx, salary.id, { type: 'income', date: '2026-01-15', amountCents: 300000 });
    await createTransaction(ctx, groceries.id, { date: '2026-01-20', amountCents: 1000 });
    await createTransaction(ctx, groceries.id, { date: '2026-01-21', amountCents: 2000 });
    await createTransaction(ctx, groceries.id, { date: '2026-03-01', amountCents: 4000 });
    await createTransaction(ctx, groceries.id, { date: '2025-12-31', amountCents: 9999 }); // before window
    await createTransaction(ctx, groceries.id, { date: '2026-04-01', amountCents: 8888 }); // after window
    const res = await ctx.api.get('/api/summary/trend?end=2026-03&months=3');
    expect(res.body).toEqual([
      { month: '2026-01', incomeCents: 300000, expenseCents: 3000 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 0, expenseCents: 4000 },
    ]);
  });

  it('supports 1 and 24 months', async () => {
    expect((await ctx.api.get('/api/summary/trend?end=2026-03&months=1')).body).toHaveLength(1);
    const long = await ctx.api.get('/api/summary/trend?end=2026-03&months=24');
    expect(long.body).toHaveLength(24);
    expect(long.body[0].month).toBe('2024-04');
    expect(long.body[23].month).toBe('2026-03');
  });
});

describe('monthRange', () => {
  it('walks back across years', () => {
    expect(monthRange('2026-01', 3)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(monthRange('2026-06', 1)).toEqual(['2026-06']);
  });
});
