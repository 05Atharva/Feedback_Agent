import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, expectValidationField, makeCategory, makeTransaction } from './helpers.js';

describe('GET /api/summary', () => {
  it('requires a valid month', async () => {
    const { app } = createTestContext();
    for (const qs of ['', '?month=2026', '?month=2026-00', '?month=bad']) {
      const res = await request(app).get(`/api/summary${qs}`);
      expect(res.status, qs).toBe(400);
      expectValidationField(res.body, 'month');
    }
  });

  it('returns zeros for an empty month', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/summary?month=2026-03');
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

  it('totals the month, orders categories by total then name, and mirrors budgets', async () => {
    const { app } = createTestContext();
    const groceries = await makeCategory(app, { name: 'Groceries', color: '#22c55e' });
    const bills = await makeCategory(app, { name: 'Bills', color: '#111111' });
    const alpha = await makeCategory(app, { name: 'Alpha', color: '#222222' });
    const unused = await makeCategory(app, { name: 'Unused' });
    const pay = await makeCategory(app, { name: 'Pay', type: 'income' });
    await makeTransaction(app, groceries.id, { date: '2026-03-02', amountCents: 40000 });
    await makeTransaction(app, groceries.id, { date: '2026-03-20', amountCents: 20000 });
    await makeTransaction(app, bills.id, { date: '2026-03-05', amountCents: 5000 });
    await makeTransaction(app, alpha.id, { date: '2026-03-05', amountCents: 5000 });
    await makeTransaction(app, groceries.id, { date: '2026-02-28', amountCents: 123 });
    await makeTransaction(app, pay.id, { type: 'income', date: '2026-03-01', amountCents: 500000 });
    const budget = await request(app)
      .post('/api/budgets')
      .send({ categoryId: groceries.id, month: '2026-03', limitCents: 80000 });
    await request(app).post('/api/budgets').send({ categoryId: unused.id, month: '2026-03', limitCents: 1000 });

    const res = await request(app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2026-03');
    expect(res.body.incomeCents).toBe(500000);
    expect(res.body.expenseCents).toBe(70000);
    expect(res.body.netCents).toBe(430000);
    expect(res.body.byCategory).toEqual([
      { categoryId: groceries.id, name: 'Groceries', color: '#22c55e', totalCents: 60000 },
      { categoryId: alpha.id, name: 'Alpha', color: '#222222', totalCents: 5000 },
      { categoryId: bills.id, name: 'Bills', color: '#111111', totalCents: 5000 },
    ]);
    expect(res.body.budgets).toEqual([
      { budgetId: budget.body.id, categoryId: groceries.id, limitCents: 80000, spentCents: 60000, percentUsed: 75 },
      { budgetId: 2, categoryId: unused.id, limitCents: 1000, spentCents: 0, percentUsed: 0 },
    ]);
    const list = await request(app).get('/api/budgets?month=2026-03');
    expect(res.body.budgets.map((b: { budgetId: number }) => b.budgetId)).toEqual(
      list.body.map((b: { id: number }) => b.id),
    );
  });

  it('can be negative when expenses exceed income', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    await makeTransaction(app, c.id, { amountCents: 1000 });
    const res = await request(app).get('/api/summary?month=2026-03');
    expect(res.body.netCents).toBe(-1000);
  });
});

describe('GET /api/summary/trend', () => {
  it('requires end and validates months', async () => {
    const { app } = createTestContext();
    for (const qs of ['', '?end=bad', '?end=2026-13', '?end=2026-03&months=0', '?end=2026-03&months=25', '?end=2026-03&months=abc', '?end=2026-03&months=1.5']) {
      const res = await request(app).get(`/api/summary/trend${qs}`);
      expect(res.status, qs).toBe(400);
      expect(res.body.error.details.length).toBeGreaterThan(0);
    }
  });

  it('returns 6 zero-filled months by default, oldest first, crossing a year boundary', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/summary/trend?end=2026-02');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'].map((month) => ({
        month,
        incomeCents: 0,
        expenseCents: 0,
      })),
    );
  });

  it('aggregates income and expenses per month and honours months=1 and months=24', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const pay = await makeCategory(app, { name: 'Pay', type: 'income' });
    await makeTransaction(app, c.id, { date: '2026-01-10', amountCents: 1000 });
    await makeTransaction(app, c.id, { date: '2026-01-31', amountCents: 500 });
    await makeTransaction(app, pay.id, { type: 'income', date: '2026-01-15', amountCents: 9000 });
    await makeTransaction(app, c.id, { date: '2026-03-01', amountCents: 700 });
    await makeTransaction(app, c.id, { date: '2025-12-31', amountCents: 111 });
    await makeTransaction(app, c.id, { date: '2026-04-01', amountCents: 222 });

    const three = await request(app).get('/api/summary/trend?end=2026-03&months=3');
    expect(three.body).toEqual([
      { month: '2026-01', incomeCents: 9000, expenseCents: 1500 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 0, expenseCents: 700 },
    ]);
    const one = await request(app).get('/api/summary/trend?end=2026-01&months=1');
    expect(one.body).toEqual([{ month: '2026-01', incomeCents: 9000, expenseCents: 1500 }]);
    const max = await request(app).get('/api/summary/trend?end=2026-04&months=24');
    expect(max.body).toHaveLength(24);
    expect(max.body[0].month).toBe('2024-05');
    expect(max.body[23]).toEqual({ month: '2026-04', incomeCents: 0, expenseCents: 222 });
  });
});
