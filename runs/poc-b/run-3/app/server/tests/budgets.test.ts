import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectValidation, makeFixture, type Fixture } from './helpers.ts';

let fx: Fixture;
beforeEach(async () => {
  fx = await makeFixture();
});

const spend = (cat: number, date: string, amountCents: number, type: 'expense' | 'income' = 'expense') =>
  createTransaction(fx.app, { type, amountCents, categoryId: cat, date, description: 'item' });

describe('budgets', () => {
  it('creates, patches and deletes a budget', async () => {
    const created = await request(fx.app)
      .post('/api/budgets')
      .send({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 80000 });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 80000 });
    expect(created.body.id).toBeGreaterThan(0);

    const patched = await request(fx.app)
      .patch(`/api/budgets/${created.body.id}`)
      .send({ limitCents: 90000, month: '2030-01', categoryId: 999 });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ limitCents: 90000, month: '2026-03', categoryId: fx.expenseCat });

    const del = await request(fx.app).delete(`/api/budgets/${created.body.id}`);
    expect(del.status).toBe(204);
    expect((await request(fx.app).delete(`/api/budgets/${created.body.id}`)).status).toBe(404);
    expect((await request(fx.app).get('/api/budgets?month=2026-03')).body).toEqual([]);
  });

  it('validates the create body', async () => {
    const base = { categoryId: fx.expenseCat, month: '2026-03', limitCents: 1000 };
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ categoryId: undefined }, 'categoryId'],
      [{ categoryId: 'x' }, 'categoryId'],
      [{ month: undefined }, 'month'],
      [{ month: '2026-13' }, 'month'],
      [{ month: '2026-00' }, 'month'],
      [{ month: '2026-3' }, 'month'],
      [{ month: '2026-03-01' }, 'month'],
      [{ limitCents: undefined }, 'limitCents'],
      [{ limitCents: 0 }, 'limitCents'],
      [{ limitCents: 1.5 }, 'limitCents'],
      [{ limitCents: '100' }, 'limitCents'],
      [{ limitCents: 100_000_001 }, 'limitCents'],
    ];
    for (const [override, field] of cases) {
      const res = await request(fx.app).post('/api/budgets').send({ ...base, ...override });
      expect(res.status, JSON.stringify(override)).toBe(400);
      expectValidation(res.body, field);
    }
  });

  it('rejects income and unknown categories on categoryId', async () => {
    const income = await request(fx.app).post('/api/budgets').send({ categoryId: fx.incomeCat, month: '2026-03', limitCents: 1000 });
    expect(income.status).toBe(400);
    expectValidation(income.body, 'categoryId');
    const unknown = await request(fx.app).post('/api/budgets').send({ categoryId: 777, month: '2026-03', limitCents: 1000 });
    expect(unknown.status).toBe(400);
    expectValidation(unknown.body, 'categoryId');
  });

  it('returns 409 CONFLICT for a duplicate category+month but allows other months', async () => {
    const body = { categoryId: fx.expenseCat, month: '2026-03', limitCents: 1000 };
    expect((await request(fx.app).post('/api/budgets').send(body)).status).toBe(201);
    const dup = await request(fx.app).post('/api/budgets').send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect((await request(fx.app).post('/api/budgets').send({ ...body, month: '2026-04' })).status).toBe(201);
  });

  it('validates PATCH and ids', async () => {
    const created = await request(fx.app).post('/api/budgets').send({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 1000 });
    const url = `/api/budgets/${created.body.id}`;
    for (const body of [{}, { limitCents: 0 }, { limitCents: 'a' }, { limitCents: 2.5 }]) {
      const res = await request(fx.app).patch(url).send(body);
      expect(res.status).toBe(400);
      expectValidation(res.body, 'limitCents');
    }
    for (const id of ['999', 'abc']) {
      expect((await request(fx.app).patch(`/api/budgets/${id}`).send({ limitCents: 5 })).status).toBe(404);
      expect((await request(fx.app).delete(`/api/budgets/${id}`)).status).toBe(404);
    }
  });

  it('requires a valid month for GET', async () => {
    for (const qs of ['', '?month=', '?month=2026-13', '?month=March', '?month=2026-03&month=2026-04']) {
      const res = await request(fx.app).get(`/api/budgets${qs}`);
      expect(res.status, qs).toBe(400);
      expectValidation(res.body, 'month');
    }
  });

  it('computes progress, rounding percentUsed to one decimal, sorted by category name', async () => {
    const zeta = await createCategory(fx.app, 'zeta', 'expense', '#123456');
    const alpha = await createCategory(fx.app, 'Alpha', 'expense', '#654321');
    await request(fx.app).post('/api/budgets').send({ categoryId: zeta, month: '2026-03', limitCents: 3000 });
    await request(fx.app).post('/api/budgets').send({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 80000 });
    await request(fx.app).post('/api/budgets').send({ categoryId: alpha, month: '2026-03', limitCents: 1000 });
    await request(fx.app).post('/api/budgets').send({ categoryId: alpha, month: '2026-04', limitCents: 1000 });

    await spend(fx.expenseCat, '2026-03-01', 50000);
    await spend(fx.expenseCat, '2026-03-31', 10000);
    await spend(fx.expenseCat, '2026-02-28', 99999); // other month
    await spend(fx.expenseCat, '2026-04-01', 99999); // other month
    await spend(zeta, '2026-03-10', 1000); // 33.333...%
    await spend(alpha, '2026-03-10', 1500); // over budget

    const res = await request(fx.app).get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Alpha', 'Groceries', 'zeta']);
    const [a, g, z] = res.body;
    expect(a).toMatchObject({ categoryColor: '#654321', limitCents: 1000, spentCents: 1500, remainingCents: -500, percentUsed: 150 });
    expect(g).toMatchObject({ categoryColor: '#22c55e', spentCents: 60000, remainingCents: 20000, percentUsed: 75 });
    expect(z).toMatchObject({ spentCents: 1000, remainingCents: 2000, percentUsed: 33.3 });
    expect(g.month).toBe('2026-03');
    expect(g.id).toBeGreaterThan(0);
  });

  it('counts only expense transactions and reports zero spend as 0 percent', async () => {
    await request(fx.app).post('/api/budgets').send({ categoryId: fx.expenseCat, month: '2026-03', limitCents: 7 });
    const [b] = (await request(fx.app).get('/api/budgets?month=2026-03')).body;
    expect(b).toMatchObject({ spentCents: 0, remainingCents: 7, percentUsed: 0 });
    await spend(fx.expenseCat, '2026-03-02', 1);
    const [b2] = (await request(fx.app).get('/api/budgets?month=2026-03')).body;
    expect(b2.percentUsed).toBe(14.3);
  });
});
