import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, addTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
let groceries: { id: number };
let dining: { id: number };
let fun: { id: number };
let salary: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  groceries = await addCategory(ctx.app, { name: 'Groceries', color: '#22c55e' });
  dining = await addCategory(ctx.app, { name: 'Dining', color: '#ef4444' });
  fun = await addCategory(ctx.app, { name: 'Fun', color: '#a855f7' });
  salary = await addCategory(ctx.app, { name: 'Salary', type: 'income', color: '#16a34a' });
});

describe('GET /api/summary', () => {
  it('requires a valid month', async () => {
    expectError(await request(ctx.app).get('/api/summary'), 400, 'VALIDATION_ERROR', 'month');
    expectError(await request(ctx.app).get('/api/summary?month=2026-00'), 400, 'VALIDATION_ERROR', 'month');
    expectError(await request(ctx.app).get('/api/summary?month=2026-3'), 400, 'VALIDATION_ERROR', 'month');
  });

  it('returns zeros and empty arrays for a month without data', async () => {
    const res = await request(ctx.app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] });
  });

  it('totals the month, orders byCategory by total desc then name, and mirrors budgets', async () => {
    await addTransaction(ctx.app, salary.id, { type: 'income', amountCents: 500000, date: '2026-03-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 60000, date: '2026-03-02' });
    await addTransaction(ctx.app, dining.id, { amountCents: 30000, date: '2026-03-03' });
    await addTransaction(ctx.app, fun.id, { amountCents: 30000, date: '2026-03-31' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 3450, date: '2026-03-31' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 777, date: '2026-04-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 888, date: '2026-02-28' });
    await addTransaction(ctx.app, salary.id, { type: 'income', amountCents: 999, date: '2026-04-01' });
    await request(ctx.app).post('/api/budgets').send({ categoryId: groceries.id, month: '2026-03', limitCents: 80000 });
    await request(ctx.app).post('/api/budgets').send({ categoryId: dining.id, month: '2026-03', limitCents: 20000 });

    const res = await request(ctx.app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.incomeCents).toBe(500000);
    expect(res.body.expenseCents).toBe(123450);
    expect(res.body.netCents).toBe(376550);
    expect(res.body.byCategory).toEqual([
      { categoryId: groceries.id, name: 'Groceries', color: '#22c55e', totalCents: 63450 },
      { categoryId: dining.id, name: 'Dining', color: '#ef4444', totalCents: 30000 },
      { categoryId: fun.id, name: 'Fun', color: '#a855f7', totalCents: 30000 },
    ]);
    const budgetsList = (await request(ctx.app).get('/api/budgets?month=2026-03')).body;
    expect(res.body.budgets).toEqual(
      budgetsList.map((b: { id: number; categoryId: number; limitCents: number; spentCents: number; percentUsed: number }) => ({
        budgetId: b.id,
        categoryId: b.categoryId,
        limitCents: b.limitCents,
        spentCents: b.spentCents,
        percentUsed: b.percentUsed,
      })),
    );
    expect(res.body.budgets.map((b: { categoryId: number }) => b.categoryId)).toEqual([dining.id, groceries.id]);
    expect(res.body.budgets[0]).toMatchObject({ spentCents: 30000, percentUsed: 150 });
  });

  it('excludes income categories from byCategory', async () => {
    await addTransaction(ctx.app, salary.id, { type: 'income', amountCents: 100, date: '2026-03-01' });
    expect((await request(ctx.app).get('/api/summary?month=2026-03')).body.byCategory).toEqual([]);
  });
});

describe('GET /api/summary/trend', () => {
  it('requires end and validates months', async () => {
    expectError(await request(ctx.app).get('/api/summary/trend'), 400, 'VALIDATION_ERROR', 'end');
    expectError(await request(ctx.app).get('/api/summary/trend?end=2026-13'), 400, 'VALIDATION_ERROR', 'end');
    for (const m of ['0', '25', '-1', 'x', '1.5']) {
      expectError(await request(ctx.app).get(`/api/summary/trend?end=2026-03&months=${m}`), 400, 'VALIDATION_ERROR', 'months');
    }
  });

  it('returns six zero-filled months by default, oldest first', async () => {
    const res = await request(ctx.app).get('/api/summary/trend?end=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03'].map((month) => ({ month, incomeCents: 0, expenseCents: 0 })),
    );
  });

  it('aggregates income and expenses per month and zero-fills gaps', async () => {
    await addTransaction(ctx.app, salary.id, { type: 'income', amountCents: 1000, date: '2025-12-31' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 200, date: '2026-01-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 300, date: '2026-01-15' });
    await addTransaction(ctx.app, salary.id, { type: 'income', amountCents: 5000, date: '2026-03-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 50, date: '2026-03-31' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 9999, date: '2026-04-01' });
    await addTransaction(ctx.app, groceries.id, { amountCents: 9999, date: '2025-08-01' });
    const res = await request(ctx.app).get('/api/summary/trend?end=2026-03&months=4');
    expect(res.body).toEqual([
      { month: '2025-12', incomeCents: 1000, expenseCents: 0 },
      { month: '2026-01', incomeCents: 0, expenseCents: 500 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 5000, expenseCents: 50 },
    ]);
  });

  it('supports 1 and 24 months and crosses year boundaries', async () => {
    const one = await request(ctx.app).get('/api/summary/trend?end=2026-01&months=1');
    expect(one.body).toEqual([{ month: '2026-01', incomeCents: 0, expenseCents: 0 }]);
    const many = await request(ctx.app).get('/api/summary/trend?end=2026-01&months=24');
    expect(many.body).toHaveLength(24);
    expect(many.body[0].month).toBe('2024-02');
    expect(many.body[23].month).toBe('2026-01');
  });
});
