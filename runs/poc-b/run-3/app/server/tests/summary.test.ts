import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectValidation, makeFixture, type Fixture } from './helpers.ts';

let fx: Fixture;
beforeEach(async () => {
  fx = await makeFixture();
});

const tx = (type: 'expense' | 'income', categoryId: number, date: string, amountCents: number) =>
  createTransaction(fx.app, { type, amountCents, categoryId, date, description: 'item' });

describe('GET /api/summary', () => {
  it('returns zeros and empty arrays for an empty month', async () => {
    const res = await request(fx.app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [],
    });
  });

  it('totals the month, ranks byCategory and mirrors the budgets endpoint', async () => {
    const dining = await createCategory(fx.app, 'Dining', 'expense', '#f97316');
    const apple = await createCategory(fx.app, 'Apple', 'expense', '#111111');
    const unused = await createCategory(fx.app, 'Unused', 'expense', '#222222');
    await tx('income', fx.incomeCat, '2026-03-01', 500000);
    await tx('expense', fx.expenseCat, '2026-03-05', 60000);
    await tx('expense', dining, '2026-03-06', 30000);
    await tx('expense', apple, '2026-03-07', 30000); // ties with Dining -> name order
    await tx('expense', fx.expenseCat, '2026-02-28', 777); // outside the month
    await tx('expense', fx.expenseCat, '2026-04-01', 777);
    await request(fx.app).post('/api/budgets').send({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 80000 });
    await request(fx.app).post('/api/budgets').send({ categoryId: unused, month: '2026-03', limitCents: 5000 });
    await request(fx.app).post('/api/budgets').send({ categoryId: dining, month: '2026-04', limitCents: 5000 });

    const res = await request(fx.app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ month: '2026-03', incomeCents: 500000, expenseCents: 120000, netCents: 380000 });
    expect(res.body.byCategory).toEqual([
      { categoryId: fx.expenseCat, name: 'Groceries', color: '#22c55e', totalCents: 60000 },
      { categoryId: apple, name: 'Apple', color: '#111111', totalCents: 30000 },
      { categoryId: dining, name: 'Dining', color: '#f97316', totalCents: 30000 },
    ]);
    expect(res.body.budgets).toHaveLength(2);
    expect(res.body.budgets[0]).toEqual({
      budgetId: expect.any(Number), categoryId: fx.expenseCat, limitCents: 80000, spentCents: 60000, percentUsed: 75,
    });
    expect(res.body.budgets[1]).toMatchObject({ categoryId: unused, spentCents: 0, percentUsed: 0 });

    const direct = (await request(fx.app).get('/api/budgets?month=2026-03')).body as Array<{
      id: number; categoryId: number; limitCents: number; spentCents: number; percentUsed: number;
    }>;
    expect(res.body.budgets).toEqual(
      direct.map((b) => ({ budgetId: b.id, categoryId: b.categoryId, limitCents: b.limitCents, spentCents: b.spentCents, percentUsed: b.percentUsed })),
    );
  });

  it('can be negative net', async () => {
    await tx('expense', fx.expenseCat, '2026-03-05', 1000);
    expect((await request(fx.app).get('/api/summary?month=2026-03')).body.netCents).toBe(-1000);
  });

  it('requires a valid month', async () => {
    for (const qs of ['', '?month=2026-3', '?month=2026-13']) {
      const res = await request(fx.app).get(`/api/summary${qs}`);
      expect(res.status).toBe(400);
      expectValidation(res.body, 'month');
    }
  });
});

describe('GET /api/summary/trend', () => {
  it('returns 6 zero-filled months by default, oldest first', async () => {
    await tx('income', fx.incomeCat, '2026-03-01', 1000);
    await tx('expense', fx.expenseCat, '2026-03-31', 400);
    await tx('expense', fx.expenseCat, '2026-01-15', 250);
    await tx('expense', fx.expenseCat, '2025-09-30', 999); // before window
    const res = await request(fx.app).get('/api/summary/trend?end=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { month: '2025-10', incomeCents: 0, expenseCents: 0 },
      { month: '2025-11', incomeCents: 0, expenseCents: 0 },
      { month: '2025-12', incomeCents: 0, expenseCents: 0 },
      { month: '2026-01', incomeCents: 0, expenseCents: 250 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 1000, expenseCents: 400 },
    ]);
  });

  it('honours months=N from 1 to 24 across year boundaries', async () => {
    const one = await request(fx.app).get('/api/summary/trend?end=2026-01&months=1');
    expect(one.body).toEqual([{ month: '2026-01', incomeCents: 0, expenseCents: 0 }]);
    const many = await request(fx.app).get('/api/summary/trend?end=2026-02&months=24');
    expect(many.body).toHaveLength(24);
    expect(many.body[0].month).toBe('2024-03');
    expect(many.body[23].month).toBe('2026-02');
    const twelve = await request(fx.app).get('/api/summary/trend?end=2026-01&months=3');
    expect(twelve.body.map((m: { month: string }) => m.month)).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('validates end and months', async () => {
    const cases: Array<[string, string]> = [
      ['', 'end'],
      ['?months=3', 'end'],
      ['?end=2026-13', 'end'],
      ['?end=2026-03&months=0', 'months'],
      ['?end=2026-03&months=25', 'months'],
      ['?end=2026-03&months=abc', 'months'],
      ['?end=2026-03&months=2.5', 'months'],
      ['?end=2026-03&months=-1', 'months'],
    ];
    for (const [qs, field] of cases) {
      const res = await request(fx.app).get(`/api/summary/trend${qs}`);
      expect(res.status, qs).toBe(400);
      expectValidation(res.body, field);
    }
  });
});
