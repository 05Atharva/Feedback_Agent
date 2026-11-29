import { describe, expect, it } from 'vitest';
import { monthRange } from '../src/services/summary.js';
import { makeCategory, makeTx, setup } from './helpers.js';

const fieldsOf = (res: { body: { error: { details: { field: string }[] } } }): string[] =>
  res.body.error.details.map((d) => d.field).sort();

describe('budgets', () => {
  it('creates, patches and deletes a budget', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const created = await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-03', limitCents: 50000 });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ id: 1, categoryId: cat.id, month: '2026-03', limitCents: 50000 });

    await new Promise((r) => setTimeout(r, 5));
    const patched = await ctx.api.patch(`/api/budgets/${created.body.id}`).send({ limitCents: 60000, month: '2030-01' });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ limitCents: 60000, month: '2026-03' });
    expect(patched.body.updatedAt > patched.body.createdAt).toBe(true);

    const del = await ctx.api.delete(`/api/budgets/${created.body.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await ctx.api.delete(`/api/budgets/${created.body.id}`)).status).toBe(404);
  });

  it('validates the body and reports every field', async () => {
    const { api } = setup();
    const res = await api.post('/api/budgets').send({ categoryId: 'a', month: '2026-13', limitCents: 0 });
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(['categoryId', 'limitCents', 'month']);
    const empty = await api.post('/api/budgets').send({});
    expect(fieldsOf(empty)).toEqual(['categoryId', 'limitCents', 'month']);
    for (const month of ['2026-00', '2026-1', '202603', '2026-03-01']) {
      expect((await api.post('/api/budgets').send({ categoryId: 1, month, limitCents: 1 })).status).toBe(400);
    }
    expect(
      (await api.post('/api/budgets').send({ categoryId: 1, month: '2026-03', limitCents: 100000001 })).status,
    ).toBe(400);
  });

  it('rejects income and unknown categories with details on categoryId', async () => {
    const ctx = setup();
    const income = await makeCategory(ctx, 'Salary', 'income');
    const res = await ctx.api.post('/api/budgets').send({ categoryId: income.id, month: '2026-03', limitCents: 100 });
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(['categoryId']);
    const missing = await ctx.api.post('/api/budgets').send({ categoryId: 999, month: '2026-03', limitCents: 100 });
    expect(missing.status).toBe(400);
    expect(fieldsOf(missing)).toEqual(['categoryId']);
  });

  it('rejects a duplicate category+month with 409 but allows another month', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-03', limitCents: 100 });
    const dup = await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-03', limitCents: 200 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const other = await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-04', limitCents: 200 });
    expect(other.status).toBe(201);
  });

  it('PATCH validates limitCents and the id', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const b = await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-03', limitCents: 100 });
    for (const body of [{}, { limitCents: 0 }, { limitCents: 'x' }, { limitCents: 1.5 }]) {
      const res = await ctx.api.patch(`/api/budgets/${b.body.id}`).send(body);
      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toEqual(['limitCents']);
    }
    expect((await ctx.api.patch('/api/budgets/999').send({ limitCents: 5 })).status).toBe(404);
    expect((await ctx.api.patch('/api/budgets/abc').send({ limitCents: 5 })).status).toBe(404);
  });

  it('requires a valid month on GET', async () => {
    const { api } = setup();
    for (const qs of ['', '?month=', '?month=2026-13', '?month=March', '?month=2026-03&month=2026-04']) {
      const res = await api.get(`/api/budgets${qs}`);
      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toEqual(['month']);
    }
  });

  it('computes progress, sorted by category name, scoped to the month and expenses', async () => {
    const ctx = setup();
    const zoo = await makeCategory(ctx, 'zoo', 'expense', '#112233');
    const apple = await makeCategory(ctx, 'Apple', 'expense', '#AABBCC');
    const mid = await makeCategory(ctx, 'Mid');
    await ctx.api.post('/api/budgets').send({ categoryId: zoo.id, month: '2026-03', limitCents: 3000 });
    await ctx.api.post('/api/budgets').send({ categoryId: apple.id, month: '2026-03', limitCents: 30000 });
    await ctx.api.post('/api/budgets').send({ categoryId: mid.id, month: '2026-03', limitCents: 3 });
    await ctx.api.post('/api/budgets').send({ categoryId: apple.id, month: '2026-04', limitCents: 1000 });

    await makeTx(ctx, zoo.id, { date: '2026-03-01', amountCents: 2000 });
    await makeTx(ctx, zoo.id, { date: '2026-03-31', amountCents: 2000 });
    await makeTx(ctx, zoo.id, { date: '2026-02-28', amountCents: 9999 });
    await makeTx(ctx, zoo.id, { date: '2026-04-01', amountCents: 9999 });
    await makeTx(ctx, apple.id, { date: '2026-03-10', amountCents: 10000 });
    await makeTx(ctx, mid.id, { date: '2026-03-10', amountCents: 1 });

    const res = await ctx.api.get('/api/budgets?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body.map((b: { categoryName: string }) => b.categoryName)).toEqual(['Apple', 'Mid', 'zoo']);
    const [a, m, z] = res.body;
    expect(a).toMatchObject({
      categoryColor: '#aabbcc', limitCents: 30000, spentCents: 10000, remainingCents: 20000, percentUsed: 33.3,
    });
    expect(m).toMatchObject({ spentCents: 1, remainingCents: 2, percentUsed: 33.3 });
    expect(z).toMatchObject({ spentCents: 4000, remainingCents: -1000, percentUsed: 133.3 });

    const april = await ctx.api.get('/api/budgets?month=2026-04');
    expect(april.body).toHaveLength(1);
    expect(april.body[0]).toMatchObject({ spentCents: 0, percentUsed: 0, remainingCents: 1000 });
    expect((await ctx.api.get('/api/budgets?month=2026-05')).body).toEqual([]);
  });

  it('rounds percentUsed to one decimal', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    await ctx.api.post('/api/budgets').send({ categoryId: cat.id, month: '2026-03', limitCents: 3 });
    await makeTx(ctx, cat.id, { amountCents: 2 });
    const res = await ctx.api.get('/api/budgets?month=2026-03');
    expect(res.body[0].percentUsed).toBe(66.7);
  });
});

describe('summary', () => {
  it('requires a valid month', async () => {
    const { api } = setup();
    expect((await api.get('/api/summary')).status).toBe(400);
    const bad = await api.get('/api/summary?month=2026-99');
    expect(bad.status).toBe(400);
    expect(fieldsOf(bad)).toEqual(['month']);
  });

  it('returns zeros and empty arrays for an empty month', async () => {
    const { api } = setup();
    const res = await api.get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [],
    });
  });

  it('totals the month, orders byCategory and mirrors budgets', async () => {
    const ctx = setup();
    const groceries = await makeCategory(ctx, 'Groceries', 'expense', '#22C55E');
    const fun = await makeCategory(ctx, 'Fun', 'expense', '#a855f7');
    const apple = await makeCategory(ctx, 'Apple', 'expense', '#000000');
    const unused = await makeCategory(ctx, 'Unused');
    const salary = await makeCategory(ctx, 'Salary', 'income');
    await makeTx(ctx, groceries.id, { date: '2026-03-05', amountCents: 60000 });
    await makeTx(ctx, fun.id, { date: '2026-03-06', amountCents: 5000 });
    await makeTx(ctx, apple.id, { date: '2026-03-06', amountCents: 5000 });
    await makeTx(ctx, fun.id, { date: '2026-02-28', amountCents: 777 });
    await makeTx(ctx, salary.id, { type: 'income', date: '2026-03-01', amountCents: 500000 });
    const b1 = await ctx.api.post('/api/budgets').send({ categoryId: groceries.id, month: '2026-03', limitCents: 80000 });
    await ctx.api.post('/api/budgets').send({ categoryId: unused.id, month: '2026-03', limitCents: 1000 });

    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ month: '2026-03', incomeCents: 500000, expenseCents: 70000, netCents: 430000 });
    expect(res.body.byCategory).toEqual([
      { categoryId: groceries.id, name: 'Groceries', color: '#22c55e', totalCents: 60000 },
      { categoryId: apple.id, name: 'Apple', color: '#000000', totalCents: 5000 },
      { categoryId: fun.id, name: 'Fun', color: '#a855f7', totalCents: 5000 },
    ]);
    const list = await ctx.api.get('/api/budgets?month=2026-03');
    expect(res.body.budgets).toEqual(
      list.body.map((b: Record<string, number>) => ({
        budgetId: b.id, categoryId: b.categoryId, limitCents: b.limitCents,
        spentCents: b.spentCents, percentUsed: b.percentUsed,
      })),
    );
    expect(res.body.budgets.find((b: { budgetId: number }) => b.budgetId === b1.body.id)).toEqual({
      budgetId: b1.body.id, categoryId: groceries.id, limitCents: 80000, spentCents: 60000, percentUsed: 75,
    });
  });

  it('gives negative net when expenses exceed income', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    await makeTx(ctx, cat.id, { amountCents: 1500 });
    const res = await ctx.api.get('/api/summary?month=2026-03');
    expect(res.body.netCents).toBe(-1500);
  });
});

describe('summary trend', () => {
  it('returns 6 zero-filled months by default, oldest first', async () => {
    const ctx = setup();
    const exp = await makeCategory(ctx, 'Food');
    const inc = await makeCategory(ctx, 'Salary', 'income');
    await makeTx(ctx, exp.id, { date: '2026-03-05', amountCents: 1000 });
    await makeTx(ctx, exp.id, { date: '2026-03-06', amountCents: 500 });
    await makeTx(ctx, inc.id, { type: 'income', date: '2026-01-01', amountCents: 9000 });
    await makeTx(ctx, exp.id, { date: '2025-09-30', amountCents: 1 });
    await makeTx(ctx, exp.id, { date: '2025-10-01', amountCents: 2 });
    await makeTx(ctx, exp.id, { date: '2026-04-01', amountCents: 99999 });

    const res = await ctx.api.get('/api/summary/trend?end=2026-03');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { month: '2025-10', incomeCents: 0, expenseCents: 2 },
      { month: '2025-11', incomeCents: 0, expenseCents: 0 },
      { month: '2025-12', incomeCents: 0, expenseCents: 0 },
      { month: '2026-01', incomeCents: 9000, expenseCents: 0 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
      { month: '2026-03', incomeCents: 0, expenseCents: 1500 },
    ]);
  });

  it('supports months=1 and months=24 across year boundaries', async () => {
    const { api } = setup();
    const one = await api.get('/api/summary/trend?end=2026-01&months=1');
    expect(one.body).toEqual([{ month: '2026-01', incomeCents: 0, expenseCents: 0 }]);
    const many = await api.get('/api/summary/trend?end=2026-01&months=24');
    expect(many.body).toHaveLength(24);
    expect(many.body[0].month).toBe('2024-02');
    expect(many.body[23].month).toBe('2026-01');
  });

  it.each([
    ['', ['end']],
    ['?end=2026-3', ['end']],
    ['?end=2026-03&months=0', ['months']],
    ['?end=2026-03&months=25', ['months']],
    ['?end=2026-03&months=abc', ['months']],
    ['?months=0', ['end', 'months']],
  ])('rejects %s', async (qs, fields) => {
    const { api } = setup();
    const res = await api.get(`/api/summary/trend${qs}`);
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(fields);
  });

  it('monthRange spans year boundaries', () => {
    expect(monthRange('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });
});
