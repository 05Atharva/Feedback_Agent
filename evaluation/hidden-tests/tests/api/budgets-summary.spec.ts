import { test, expect } from '@playwright/test';
import { createBudget, createCategory, createTx, expectError, rnd, uniqueYear } from '../helpers';

test.describe('budgets', () => {
  test('create returns 201 with shape', async ({ request }) => {
    const c = await createCategory(request);
    const month = `${uniqueYear()}-06`;
    const res = await request.post('/api/budgets', { data: { categoryId: c.id, month, limitCents: 40000 } });
    expect(res.status()).toBe(201);
    const b = await res.json();
    expect(b).toMatchObject({ categoryId: c.id, month, limitCents: 40000 });
    expect(Number.isInteger(b.id)).toBe(true);
  });

  test('income category is rejected on categoryId', async ({ request }) => {
    const inc = await createCategory(request, { type: 'income' });
    await expectError(
      await request.post('/api/budgets', { data: { categoryId: inc.id, month: '2401-01', limitCents: 100 } }),
      400, 'VALIDATION_ERROR', 'categoryId');
  });

  test('duplicate category+month is 409 CONFLICT', async ({ request }) => {
    const c = await createCategory(request);
    const month = `${uniqueYear()}-02`;
    await createBudget(request, { categoryId: c.id, month, limitCents: 100 });
    await expectError(await request.post('/api/budgets', { data: { categoryId: c.id, month, limitCents: 200 } }), 409, 'CONFLICT');
  });

  test('validation: bad month and bad limit', async ({ request }) => {
    const c = await createCategory(request);
    for (const month of ['2026-13', '2026-00', '2026-1', 'March']) {
      await expectError(await request.post('/api/budgets', { data: { categoryId: c.id, month, limitCents: 100 } }), 400, 'VALIDATION_ERROR', 'month');
    }
    for (const limitCents of [0, -1, 10.5, 100000001]) {
      await expectError(await request.post('/api/budgets', { data: { categoryId: c.id, month: '2401-01', limitCents } }), 400, 'VALIDATION_ERROR', 'limitCents');
    }
  });

  test('GET requires a valid month', async ({ request }) => {
    await expectError(await request.get('/api/budgets'), 400, 'VALIDATION_ERROR');
    await expectError(await request.get('/api/budgets?month=2026-13'), 400, 'VALIDATION_ERROR');
  });

  test('progress: spent counts only that category, month and expense; remaining may go negative; percent 1dp', async ({ request }) => {
    const y = uniqueYear();
    const month = `${y}-07`;
    const tag = rnd();
    const zeta = await createCategory(request, { name: `zeta ${tag}` });
    const alpha = await createCategory(request, { name: `Alpha ${tag}` });
    const other = await createCategory(request);
    await createBudget(request, { categoryId: zeta.id, month, limitCents: 30000 });
    await createBudget(request, { categoryId: alpha.id, month, limitCents: 1000 });

    await createTx(request, { categoryId: zeta.id, amountCents: 10000, date: `${y}-07-01` });
    await createTx(request, { categoryId: zeta.id, amountCents: 333, date: `${y}-07-31` });
    await createTx(request, { categoryId: zeta.id, amountCents: 99999, date: `${y}-08-01` }); // other month
    await createTx(request, { categoryId: other.id, amountCents: 77777, date: `${y}-07-10` }); // other category
    await createTx(request, { categoryId: alpha.id, amountCents: 1500, date: `${y}-07-15` }); // over budget

    const res = await request.get(`/api/budgets?month=${month}`);
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list.map((b: any) => b.categoryId)).toEqual([alpha.id, zeta.id]); // sorted by category name, case-insensitive
    const [a, z] = list;
    expect(z).toMatchObject({ limitCents: 30000, spentCents: 10333, remainingCents: 19667, categoryName: zeta.name, categoryColor: zeta.color });
    expect(z.percentUsed).toBeCloseTo(34.4, 5);
    expect(a).toMatchObject({ spentCents: 1500, remainingCents: -500 });
    expect(a.percentUsed).toBeCloseTo(150.0, 5);
  });

  test('patch limit and delete', async ({ request }) => {
    const c = await createCategory(request);
    const b = await createBudget(request, { categoryId: c.id, month: `${uniqueYear()}-09`, limitCents: 100 });
    const p = await request.patch(`/api/budgets/${b.id}`, { data: { limitCents: 2500 } });
    expect(p.status()).toBe(200);
    expect((await p.json()).limitCents).toBe(2500);
    await expectError(await request.patch(`/api/budgets/${b.id}`, { data: { limitCents: 0 } }), 400, 'VALIDATION_ERROR', 'limitCents');
    expect((await request.delete(`/api/budgets/${b.id}`)).status()).toBe(204);
    await expectError(await request.delete(`/api/budgets/${b.id}`), 404, 'NOT_FOUND');
  });
});

test.describe('summary', () => {
  test('monthly totals, byCategory ordering/exclusions, budgets mirror', async ({ request }) => {
    const y = uniqueYear();
    const month = `${y}-03`;
    const tag = rnd();
    const groceries = await createCategory(request, { name: `Groceries ${tag}`, color: '#22c55e' });
    const fun = await createCategory(request, { name: `Fun ${tag}` });
    const unused = await createCategory(request, { name: `Unused ${tag}` });
    const salary = await createCategory(request, { name: `Salary ${tag}`, type: 'income' });

    await createTx(request, { categoryId: salary.id, type: 'income', amountCents: 500000, date: `${y}-03-01` });
    await createTx(request, { categoryId: groceries.id, amountCents: 40000, date: `${y}-03-02` });
    await createTx(request, { categoryId: groceries.id, amountCents: 20000, date: `${y}-03-20` });
    await createTx(request, { categoryId: fun.id, amountCents: 63450, date: `${y}-03-31` });
    await createTx(request, { categoryId: fun.id, amountCents: 11111, date: `${y}-04-01` }); // next month
    await createBudget(request, { categoryId: groceries.id, month, limitCents: 80000 });

    const res = await request.get(`/api/summary?month=${month}`);
    expect(res.status()).toBe(200);
    const s = await res.json();
    expect(s).toMatchObject({ month, incomeCents: 500000, expenseCents: 123450, netCents: 376550 });
    expect(s.byCategory.map((r: any) => r.categoryId)).toEqual([fun.id, groceries.id]);
    expect(s.byCategory[1]).toMatchObject({ categoryId: groceries.id, name: groceries.name, color: '#22c55e', totalCents: 60000 });
    expect(s.byCategory.some((r: any) => r.categoryId === unused.id || r.categoryId === salary.id)).toBe(false);
    expect(s.budgets).toHaveLength(1);
    expect(s.budgets[0]).toMatchObject({ categoryId: groceries.id, limitCents: 80000, spentCents: 60000 });
    expect(s.budgets[0].percentUsed).toBeCloseTo(75, 5);
    expect(Number.isInteger(s.budgets[0].budgetId)).toBe(true);
  });

  test('empty month returns zeros and empty arrays', async ({ request }) => {
    const s = await (await request.get(`/api/summary?month=${uniqueYear()}-11`)).json();
    expect(s).toMatchObject({ incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] });
  });

  test('summary requires valid month', async ({ request }) => {
    await expectError(await request.get('/api/summary'), 400, 'VALIDATION_ERROR');
    await expectError(await request.get('/api/summary?month=2026-1'), 400, 'VALIDATION_ERROR');
  });

  test('trend: N months ending at end, oldest first, zero-filled, crosses year boundary', async ({ request }) => {
    const y = uniqueYear();
    const c = await createCategory(request);
    const inc = await createCategory(request, { type: 'income' });
    await createTx(request, { categoryId: c.id, amountCents: 1000, date: `${y}-12-05` });
    await createTx(request, { categoryId: inc.id, type: 'income', amountCents: 7000, date: `${y + 1}-02-10` });
    const res = await request.get(`/api/summary/trend?end=${y + 1}-02&months=4`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([
      { month: `${y}-11`, incomeCents: 0, expenseCents: 0 },
      { month: `${y}-12`, incomeCents: 0, expenseCents: 1000 },
      { month: `${y + 1}-01`, incomeCents: 0, expenseCents: 0 },
      { month: `${y + 1}-02`, incomeCents: 7000, expenseCents: 0 },
    ]);
  });

  test('trend defaults to 6 months and validates params', async ({ request }) => {
    const y = uniqueYear();
    const def = await (await request.get(`/api/summary/trend?end=${y}-06`)).json();
    expect(def.map((r: any) => r.month)).toEqual([`${y}-01`, `${y}-02`, `${y}-03`, `${y}-04`, `${y}-05`, `${y}-06`]);
    await expectError(await request.get('/api/summary/trend?months=6'), 400, 'VALIDATION_ERROR');
    await expectError(await request.get(`/api/summary/trend?end=${y}-06&months=0`), 400, 'VALIDATION_ERROR');
    await expectError(await request.get(`/api/summary/trend?end=${y}-06&months=25`), 400, 'VALIDATION_ERROR');
  });
});
