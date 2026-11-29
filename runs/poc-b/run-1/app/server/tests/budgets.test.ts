import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, expectValidationField, makeCategory, makeTransaction } from './helpers.js';

describe('budgets API', () => {
  it('creates a budget', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const res = await request(app)
      .post('/api/budgets')
      .send({ categoryId: c.id, month: '2026-03', limitCents: 80000, junk: true });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, categoryId: c.id, month: '2026-03', limitCents: 80000 });
    expect(res.body.createdAt).toBeTruthy();
    expect(res.body.junk).toBeUndefined();
  });

  it.each([
    ['missing fields', {}, ['categoryId', 'month', 'limitCents']],
    ['month 00', { month: '2026-00' }, ['month']],
    ['month 13', { month: '2026-13' }, ['month']],
    ['month with day', { month: '2026-03-01' }, ['month']],
    ['month number', { month: 202603 }, ['month']],
    ['zero limit', { limitCents: 0 }, ['limitCents']],
    ['float limit', { limitCents: 10.5 }, ['limitCents']],
    ['string limit', { limitCents: '100' }, ['limitCents']],
    ['too-large limit', { limitCents: 100000001 }, ['limitCents']],
    ['string categoryId', { categoryId: 'x' }, ['categoryId']],
  ])('rejects %s', async (label, override, fields) => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const body = label === 'missing fields' ? {} : { categoryId: c.id, month: '2026-03', limitCents: 100, ...override };
    const res = await request(app).post('/api/budgets').send(body);
    expect(res.status).toBe(400);
    for (const f of fields) expectValidationField(res.body, f);
  });

  it('rejects income categories and unknown categories on field categoryId', async () => {
    const { app } = createTestContext();
    const income = await makeCategory(app, { name: 'Pay', type: 'income' });
    const a = await request(app).post('/api/budgets').send({ categoryId: income.id, month: '2026-03', limitCents: 100 });
    expect(a.status).toBe(400);
    expectValidationField(a.body, 'categoryId');
    const b = await request(app).post('/api/budgets').send({ categoryId: 999, month: '2026-03', limitCents: 100 });
    expect(b.status).toBe(400);
    expectValidationField(b.body, 'categoryId');
  });

  it('returns 409 CONFLICT for a duplicate category and month only', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const body = { categoryId: c.id, month: '2026-03', limitCents: 100 };
    expect((await request(app).post('/api/budgets').send(body)).status).toBe(201);
    const dup = await request(app).post('/api/budgets').send({ ...body, limitCents: 500 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect((await request(app).post('/api/budgets').send({ ...body, month: '2026-04' })).status).toBe(201);
  });

  it('requires a valid month for the list', async () => {
    const { app } = createTestContext();
    for (const qs of ['', '?month=', '?month=2026-13', '?month=2026-3', '?month=abc', '?month=2026-03&month=2026-04']) {
      const res = await request(app).get(`/api/budgets${qs}`);
      expect(res.status, qs).toBe(400);
      expectValidationField(res.body, 'month');
    }
    const ok = await request(app).get('/api/budgets?month=2026-03');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([]);
  });

  it('computes progress from expenses in the month only, sorted by category name', async () => {
    const { app } = createTestContext();
    const food = await makeCategory(app, { name: 'food', color: '#111111' });
    const bills = await makeCategory(app, { name: 'Bills', color: '#222222' });
    const fun = await makeCategory(app, { name: 'Fun', color: '#333333' });
    const pay = await makeCategory(app, { name: 'Pay', type: 'income' });
    await request(app).post('/api/budgets').send({ categoryId: food.id, month: '2026-03', limitCents: 30000 });
    await request(app).post('/api/budgets').send({ categoryId: bills.id, month: '2026-03', limitCents: 10000 });
    await request(app).post('/api/budgets').send({ categoryId: fun.id, month: '2026-03', limitCents: 3 });
    await request(app).post('/api/budgets').send({ categoryId: fun.id, month: '2026-04', limitCents: 5000 });

    // food: 1/3 of limit -> 33.3, boundaries of the month are included
    await makeTransaction(app, food.id, { date: '2026-03-01', amountCents: 5000 });
    await makeTransaction(app, food.id, { date: '2026-03-31', amountCents: 5000 });
    // outside the month: ignored
    await makeTransaction(app, food.id, { date: '2026-02-28', amountCents: 7777 });
    await makeTransaction(app, food.id, { date: '2026-04-01', amountCents: 7777 });
    // bills over budget
    await makeTransaction(app, bills.id, { date: '2026-03-10', amountCents: 12550 });
    // income never counts
    await makeTransaction(app, pay.id, { type: 'income', date: '2026-03-10', amountCents: 99999 });
    await makeTransaction(app, fun.id, { date: '2026-03-15', amountCents: 1 });

    const res = await request(app).get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Bills', 'food', 'Fun']);
    const [bill, foodRow, funRow] = res.body;
    expect(bill).toMatchObject({
      categoryColor: '#222222',
      limitCents: 10000,
      spentCents: 12550,
      remainingCents: -2550,
      percentUsed: 125.5,
      month: '2026-03',
    });
    expect(bill.id).toBeTypeOf('number');
    expect(bill.createdAt).toBeTruthy();
    expect(foodRow).toMatchObject({ spentCents: 10000, remainingCents: 20000, percentUsed: 33.3 });
    expect(funRow).toMatchObject({ spentCents: 1, limitCents: 3, percentUsed: 33.3 });

    const april = await request(app).get('/api/budgets?month=2026-04');
    expect(april.body).toHaveLength(1);
    expect(april.body[0]).toMatchObject({ spentCents: 0, remainingCents: 5000, percentUsed: 0 });
  });

  it('rounds percentUsed to one decimal', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 30000 });
    await makeTransaction(app, c.id, { amountCents: 20000 });
    const res = await request(app).get('/api/budgets?month=2026-03');
    expect(res.body[0].percentUsed).toBe(66.7);
  });

  it('patches the limit', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const b = await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 100 });
    const res = await request(app).patch(`/api/budgets/${b.body.id}`).send({ limitCents: 250, month: '2030-01' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ limitCents: 250, month: '2026-03', categoryId: c.id });
    expectValidationField((await request(app).patch(`/api/budgets/${b.body.id}`).send({})).body, 'limitCents');
    expectValidationField(
      (await request(app).patch(`/api/budgets/${b.body.id}`).send({ limitCents: 0 })).body,
      'limitCents',
    );
    expect((await request(app).patch('/api/budgets/999').send({ limitCents: 5 })).status).toBe(404);
    expect((await request(app).patch('/api/budgets/abc').send({ limitCents: 5 })).status).toBe(404);
  });

  it('deletes with 204 then 404', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const b = await request(app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 100 });
    const del = await request(app).delete(`/api/budgets/${b.body.id}`);
    expect(del.status).toBe(204);
    expect((await request(app).delete(`/api/budgets/${b.body.id}`)).status).toBe(404);
    expect((await request(app).delete('/api/budgets/abc')).status).toBe(404);
    expect((await request(app).get('/api/budgets?month=2026-03')).body).toEqual([]);
  });
});
