import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectValidation, makeApp, mkCategory, mkTx } from './helpers';

describe('summary API', () => {
  it('returns zeros for an empty month', async () => {
    const { app } = makeApp();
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

  it('computes totals, byCategory ordering and budgets', async () => {
    const { app } = makeApp();
    const groceries = await mkCategory(app, { name: 'Groceries', color: '#22C55E' });
    const fun = await mkCategory(app, { name: 'Fun', color: '#ff00ff' });
    const aaa = await mkCategory(app, { name: 'AAA', color: '#000001' });
    const unused = await mkCategory(app, { name: 'Unused' });
    const pay = await mkCategory(app, { name: 'Pay', type: 'income' });
    await mkTx(app, groceries.id, { amountCents: 60000, date: '2026-03-02' });
    await mkTx(app, fun.id, { amountCents: 5000, date: '2026-03-03' });
    await mkTx(app, aaa.id, { amountCents: 5000, date: '2026-03-04' });
    await mkTx(app, groceries.id, { amountCents: 9999, date: '2026-04-01' });
    await mkTx(app, pay.id, { type: 'income', amountCents: 500000, date: '2026-03-01' });
    const b = (await request(app).post('/api/budgets').send({ categoryId: groceries.id, month: '2026-03', limitCents: 80000 })).body;
    await request(app).post('/api/budgets').send({ categoryId: unused.id, month: '2026-03', limitCents: 1000 });

    const res = await request(app).get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ month: '2026-03', incomeCents: 500000, expenseCents: 70000, netCents: 430000 });
    expect(res.body.byCategory).toEqual([
      { categoryId: groceries.id, name: 'Groceries', color: '#22c55e', totalCents: 60000 },
      { categoryId: aaa.id, name: 'AAA', color: '#000001', totalCents: 5000 },
      { categoryId: fun.id, name: 'Fun', color: '#ff00ff', totalCents: 5000 },
    ]);
    expect(res.body.budgets).toEqual([
      { budgetId: b.id, categoryId: groceries.id, limitCents: 80000, spentCents: 60000, percentUsed: 75 },
      expect.objectContaining({ categoryId: unused.id, spentCents: 0, percentUsed: 0 }),
    ]);
    const budgets = (await request(app).get('/api/budgets?month=2026-03')).body;
    expect(res.body.budgets.map((x: { budgetId: number }) => x.budgetId)).toEqual(budgets.map((x: { id: number }) => x.id));
  });

  it('negative net when expenses exceed income', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    await mkTx(app, c.id, { amountCents: 100 });
    const res = await request(app).get('/api/summary?month=2026-03');
    expect(res.body.netCents).toBe(-100);
  });

  it.each(['', '?month=2026-13', '?month=x'])('rejects bad month %s', async (qs) => {
    const { app } = makeApp();
    const res = await request(app).get(`/api/summary${qs}`);
    expect(res.status).toBe(400);
    expectValidation(res.body, 'month');
  });
});

describe('trend API', () => {
  it('returns 6 zero-filled months ending at end, oldest first, by default', async () => {
    const { app } = makeApp();
    const e = await mkCategory(app);
    const i = await mkCategory(app, { name: 'Pay', type: 'income' });
    await mkTx(app, e.id, { amountCents: 1000, date: '2026-01-31' });
    await mkTx(app, e.id, { amountCents: 250, date: '2026-03-01' });
    await mkTx(app, i.id, { type: 'income', amountCents: 9000, date: '2026-03-15' });
    await mkTx(app, e.id, { amountCents: 777, date: '2025-12-31' });
    const res = await request(app).get('/api/summary/trend?end=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { month: '2025-10', incomeCents: 0, expenseCents: 0 },
      { month: '2025-11', incomeCents: 0, expenseCents: 0 },
      { month: '2025-12', incomeCents: 0, expenseCents: 777 },
      { month: '2026-01', incomeCents: 0, expenseCents: 1000 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 9000, expenseCents: 250 },
    ]);
  });

  it('supports 1 to 24 months and crosses year boundaries', async () => {
    const { app } = makeApp();
    const one = await request(app).get('/api/summary/trend?end=2026-01&months=1');
    expect(one.body).toEqual([{ month: '2026-01', incomeCents: 0, expenseCents: 0 }]);
    const many = await request(app).get('/api/summary/trend?end=2026-01&months=24');
    expect(many.body).toHaveLength(24);
    expect(many.body[0].month).toBe('2024-02');
    expect(many.body[23].month).toBe('2026-01');
  });

  it.each(['', '?end=2026-13', '?end=abc', '?end=2026-03&months=0', '?end=2026-03&months=25', '?end=2026-03&months=x', '?end=2026-03&months=1.5'])(
    'rejects invalid query %s',
    async (qs) => {
      const { app } = makeApp();
      const res = await request(app).get(`/api/summary/trend${qs}`);
      expect(res.status).toBe(400);
      expectValidation(res.body);
    },
  );
});
