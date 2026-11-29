import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectValidation, makeApp, mkCategory, mkTx } from './helpers';

describe('budgets API', () => {
  it('creates a budget and returns it', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const res = await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 80000 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ categoryId: c.id, month: '2026-03', limitCents: 80000 });
    expect(res.body.createdAt).toBeTruthy();
  });

  it.each([
    [{ month: '2026-13' }, 'month'],
    [{ month: '2026-00' }, 'month'],
    [{ month: '2026-3' }, 'month'],
    [{ month: '2026-03-01' }, 'month'],
    [{ limitCents: 0 }, 'limitCents'],
    [{ limitCents: 1.5 }, 'limitCents'],
    [{ limitCents: 100000001 }, 'limitCents'],
    [{ limitCents: '5' }, 'limitCents'],
    [{ categoryId: 'x' }, 'categoryId'],
    [{ categoryId: 9999 }, 'categoryId'],
  ])('rejects invalid override %j', async (override, field) => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const res = await request(app)
      .post('/api/budgets')
      .send({ categoryId: c.id, month: '2026-03', limitCents: 1000, ...override });
    expect(res.status).toBe(400);
    expectValidation(res.body, field);
  });

  it('rejects income categories and duplicates', async () => {
    const { app } = makeApp();
    const e = await mkCategory(app);
    const i = await mkCategory(app, { name: 'Pay', type: 'income' });
    const inc = await request(app).post('/api/budgets').send({ categoryId: i.id, month: '2026-03', limitCents: 1000 });
    expect(inc.status).toBe(400);
    expectValidation(inc.body, 'categoryId');
    await request(app).post('/api/budgets').send({ categoryId: e.id, month: '2026-03', limitCents: 1000 });
    const dup = await request(app).post('/api/budgets').send({ categoryId: e.id, month: '2026-03', limitCents: 2000 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const otherMonth = await request(app).post('/api/budgets').send({ categoryId: e.id, month: '2026-04', limitCents: 2000 });
    expect(otherMonth.status).toBe(201);
  });

  it('lists budgets with progress sorted by category name', async () => {
    const { app } = makeApp();
    const z = await mkCategory(app, { name: 'Zoo', color: '#111111' });
    const a = await mkCategory(app, { name: 'apples', color: '#222222' });
    const inc = await mkCategory(app, { name: 'Pay', type: 'income' });
    await request(app).post('/api/budgets').send({ categoryId: z.id, month: '2026-03', limitCents: 10000 });
    await request(app).post('/api/budgets').send({ categoryId: a.id, month: '2026-03', limitCents: 3000 });
    await request(app).post('/api/budgets').send({ categoryId: a.id, month: '2026-04', limitCents: 3000 });
    await mkTx(app, a.id, { amountCents: 1000, date: '2026-03-01' });
    await mkTx(app, a.id, { amountCents: 2500, date: '2026-03-31' });
    await mkTx(app, a.id, { amountCents: 777, date: '2026-04-01' });
    await mkTx(app, a.id, { amountCents: 999, date: '2026-02-28' });
    await mkTx(app, inc.id, { type: 'income', amountCents: 5000, date: '2026-03-05' });
    await mkTx(app, z.id, { amountCents: 3333, date: '2026-03-05' });

    const res = await request(app).get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['apples', 'Zoo']);
    expect(res.body[0]).toMatchObject({
      categoryName: 'apples',
      categoryColor: '#222222',
      limitCents: 3000,
      spentCents: 3500,
      remainingCents: -500,
      percentUsed: 116.7,
    });
    expect(res.body[1]).toMatchObject({ spentCents: 3333, remainingCents: 6667, percentUsed: 33.3 });
    const empty = await request(app).get('/api/budgets?month=2027-01');
    expect(empty.body).toEqual([]);
  });

  it('zero spent gives 0 percent and income transactions never count', async () => {
    const { app } = makeApp();
    const e = await mkCategory(app);
    await request(app).post('/api/budgets').send({ categoryId: e.id, month: '2026-03', limitCents: 1000 });
    const res = await request(app).get('/api/budgets?month=2026-03');
    expect(res.body[0]).toMatchObject({ spentCents: 0, remainingCents: 1000, percentUsed: 0 });
  });

  it.each(['', '?month=', '?month=2026-13', '?month=abc', '?month=2026-03-01'])('rejects bad month query %s', async (qs) => {
    const { app } = makeApp();
    const res = await request(app).get(`/api/budgets${qs}`);
    expect(res.status).toBe(400);
    expectValidation(res.body, 'month');
  });

  it('patches the limit and validates', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const b = (await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 1000 })).body;
    const res = await request(app).patch(`/api/budgets/${b.id}`).send({ limitCents: 5000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: b.id, limitCents: 5000, month: '2026-03' });
    const bad = await request(app).patch(`/api/budgets/${b.id}`).send({ limitCents: -1 });
    expect(bad.status).toBe(400);
    expectValidation(bad.body, 'limitCents');
    const missingField = await request(app).patch(`/api/budgets/${b.id}`).send({});
    expect(missingField.status).toBe(400);
    expect((await request(app).patch('/api/budgets/999').send({ limitCents: 5 })).status).toBe(404);
    expect((await request(app).patch('/api/budgets/abc').send({ limitCents: 5 })).status).toBe(404);
  });

  it('deletes budgets', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const b = (await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 1000 })).body;
    expect((await request(app).delete(`/api/budgets/${b.id}`)).status).toBe(204);
    expect((await request(app).delete(`/api/budgets/${b.id}`)).status).toBe(404);
    expect((await request(app).delete('/api/budgets/abc')).status).toBe(404);
    expect((await request(app).delete(`/api/categories/${c.id}`)).status).toBe(204);
  });
});
