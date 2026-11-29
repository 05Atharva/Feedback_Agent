import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, addTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(() => {
  ctx = makeContext();
});

const post = (url: string, body: unknown) => request(ctx.app).post(url).send(body as object);
const patch = (url: string, body: unknown) => request(ctx.app).patch(url).send(body as object);

describe('spec 4.1 error envelope', () => {
  it('every 400 on every write endpoint carries non-empty details with field + message', async () => {
    const cat = await addCategory(ctx.app);
    const t = await addTransaction(ctx.app, cat.id);
    const b = (await post('/api/budgets', { categoryId: cat.id, month: '2026-03', limitCents: 100 })).body;
    const responses = [
      await post('/api/categories', {}),
      await post('/api/categories', 'str'),
      await patch(`/api/categories/${cat.id}`, { color: 'red' }),
      await post('/api/transactions', {}),
      await patch(`/api/transactions/${t.id}`, { amountCents: 0 }),
      await post('/api/budgets', {}),
      await patch(`/api/budgets/${b.id}`, {}),
      await request(ctx.app).get('/api/categories?type=x'),
      await request(ctx.app).get('/api/transactions?pageSize=101'),
      await request(ctx.app).get('/api/transactions/export.csv?from=nope'),
      await request(ctx.app).get('/api/budgets'),
      await request(ctx.app).get('/api/summary'),
      await request(ctx.app).get('/api/summary/trend'),
      await request(ctx.app).post('/api/categories').set('Content-Type', 'application/json').send('{bad'),
    ];
    for (const res of responses) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toBeTruthy();
      expect(res.body.error.details.length).toBeGreaterThan(0);
      for (const d of res.body.error.details) {
        expect(typeof d.field).toBe('string');
        expect(d.message).toBeTruthy();
      }
    }
  });

  it('returns JSON content type for success and errors, and an empty body for 204', async () => {
    const cat = await addCategory(ctx.app);
    for (const url of [
      '/api/health',
      '/api/categories',
      `/api/categories/${cat.id}`,
      '/api/transactions',
      '/api/summary?month=2026-03',
      '/api/summary/trend?end=2026-03',
      '/api/budgets?month=2026-03',
      '/api/categories/999',
    ]) {
      const res = await request(ctx.app).get(url);
      expect(res.headers['content-type'], url).toMatch(/^application\/json/);
    }
    const del = await request(ctx.app).delete(`/api/categories/${cat.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect(del.body).toEqual({});
  });

  it.each([
    ['patch', '/api/categories'],
    ['put', '/api/transactions/1'],
    ['post', '/api/transactions/1'],
    ['patch', '/api/health'],
    ['post', '/api/summary'],
    ['delete', '/api/budgets'],
    ['put', '/api/budgets/1'],
    ['get', '/api/summary/other'],
    ['delete', '/api/transactions/export.csv'],
  ] as const)('unsupported %s %s returns a JSON 404', async (method, url) => {
    const res = await request(ctx.app)[method](url);
    expectError(res, 404, 'NOT_FOUND');
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  it('a malformed percent-encoded id is 404, not 500', async () => {
    for (const url of ['/api/categories/%E0%A4%A', '/api/transactions/%zz', '/api/budgets/%']) {
      const res = await request(ctx.app).get(url);
      expect(res.status, url).toBe(404);
    }
  });
});

describe('spec 3 category rules', () => {
  it.each(['#ABC', 'abcdef', '#GGGGGG', '#abcdef0', '#abcd', ' #abcdef', '', 123, null])('rejects color %j', async (color) => {
    expectError(await post('/api/categories', { name: 'X', type: 'expense', color }), 400, 'VALIDATION_ERROR', 'color');
  });

  it('stores #ABCDEF lower-case on create and on patch', async () => {
    const c = (await post('/api/categories', { name: 'X', type: 'expense', color: '#ABCDEF' })).body;
    expect(c.color).toBe('#abcdef');
    const p = await patch(`/api/categories/${c.id}`, { color: '#FF00AA' });
    expect(p.body.color).toBe('#ff00aa');
    expect((await request(ctx.app).get(`/api/categories/${c.id}`)).body.color).toBe('#ff00aa');
  });

  it('counts name length after trim (40 ok when padded, 41 and whitespace-only rejected)', async () => {
    const ok = await post('/api/categories', { name: `  ${'a'.repeat(40)}  `, type: 'expense', color: '#000000' });
    expect(ok.status).toBe(201);
    expect(ok.body.name).toBe('a'.repeat(40));
    expectError(await post('/api/categories', { name: 'b'.repeat(41), type: 'expense', color: '#000000' }), 400, 'VALIDATION_ERROR', 'name');
    expectError(await post('/api/categories', { name: '   ', type: 'expense', color: '#000000' }), 400, 'VALIDATION_ERROR', 'name');
  });

  it('uniqueness: trim and case collisions conflict in the same type only', async () => {
    await addCategory(ctx.app, { name: 'Food' });
    expectError(await post('/api/categories', { name: '  fOOD ', type: 'expense', color: '#000000' }), 409, 'CONFLICT');
    expect((await post('/api/categories', { name: 'FOOD', type: 'income', color: '#000000' })).status).toBe(201);
  });

  it('PATCH rename: case-change of itself ok, collision with another (any case) 409, other type ok', async () => {
    const food = await addCategory(ctx.app, { name: 'Food' });
    const rent = await addCategory(ctx.app, { name: 'Rent' });
    await addCategory(ctx.app, { name: 'Pay', type: 'income' });
    const own = await patch(`/api/categories/${food.id}`, { name: 'FOOD' });
    expect(own.status).toBe(200);
    expect(own.body.name).toBe('FOOD');
    expectError(await patch(`/api/categories/${rent.id}`, { name: 'food' }), 409, 'CONFLICT');
    expect((await patch(`/api/categories/${rent.id}`, { name: 'pay' })).status).toBe(200);
    expect((await request(ctx.app).get(`/api/categories/${food.id}`)).body.name).toBe('FOOD');
  });

  it('PATCH type: same value ok, different or null -> 400 on field type', async () => {
    const c = await addCategory(ctx.app);
    expect((await patch(`/api/categories/${c.id}`, { type: 'expense', name: 'Z' })).status).toBe(200);
    expectError(await patch(`/api/categories/${c.id}`, { type: 'income' }), 400, 'VALIDATION_ERROR', 'type');
    expectError(await patch(`/api/categories/${c.id}`, { type: null }), 400, 'VALIDATION_ERROR', 'type');
  });

  it('PATCH name/color null -> 400', async () => {
    const c = await addCategory(ctx.app);
    expectError(await patch(`/api/categories/${c.id}`, { name: null }), 400, 'VALIDATION_ERROR', 'name');
    expectError(await patch(`/api/categories/${c.id}`, { color: null }), 400, 'VALIDATION_ERROR', 'color');
  });

  it('timestamps are ISO-8601 UTC', async () => {
    const c = (await post('/api/categories', { name: 'T', type: 'expense', color: '#000000' })).body;
    expect(c.createdAt).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
    expect(c.updatedAt).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/);
  });
});

describe('spec 3/4.4 transaction rules', () => {
  let exp: { id: number };
  beforeEach(async () => {
    exp = await addCategory(ctx.app, { name: 'Food' });
    await addCategory(ctx.app, { name: 'Pay', type: 'income' });
  });
  const create = (o: Record<string, unknown>) =>
    post('/api/transactions', { type: 'expense', amountCents: 100, categoryId: exp.id, date: '2026-03-10', description: 'd', ...o });

  it.each([
    [1, 201],
    [100000000, 201],
    [0, 400],
    [100000001, 400],
    [1.5, 400],
    ['100', 400],
    [true, 400],
    [null, 400],
    [-1, 400],
  ])('amountCents %j -> %i', async (amountCents, status) => {
    const res = await create({ amountCents });
    expect(res.status).toBe(status);
    if (status === 400) expectError(res, 400, 'VALIDATION_ERROR', 'amountCents');
  });

  it.each([
    ['2024-02-29', 201],
    ['2023-02-29', 400],
    ['2026-1-05', 400],
    ['2026-01-5', 400],
    ['2026/01/05', 400],
    ['2026-01-05T00:00:00Z', 400],
    ['2026-04-31', 400],
    ['2100-02-29', 400],
    ['2000-02-29', 201],
  ])('date %s -> %i', async (date, status) => {
    const res = await create({ date });
    expect(res.status).toBe(status);
    if (status === 400) expectError(res, 400, 'VALIDATION_ERROR', 'date');
  });

  it('description: trimmed, 120 ok, 121 and blank rejected', async () => {
    expect((await create({ description: `  ${'x'.repeat(120)} ` })).body.description).toHaveLength(120);
    expectError(await create({ description: 'x'.repeat(121) }), 400, 'VALIDATION_ERROR', 'description');
    expectError(await create({ description: ' \t ' }), 400, 'VALIDATION_ERROR', 'description');
    expectError(await create({ description: 5 }), 400, 'VALIDATION_ERROR', 'description');
  });

  it('notes: 500 ok, 501 rejected, null ok, non-string rejected', async () => {
    expect((await create({ notes: 'n'.repeat(500) })).status).toBe(201);
    expectError(await create({ notes: 'n'.repeat(501) }), 400, 'VALIDATION_ERROR', 'notes');
    const n = await create({ notes: null });
    expect(n.status).toBe(201);
    expect(n.body.notes).toBeNull();
    expectError(await create({ notes: 5 }), 400, 'VALIDATION_ERROR', 'notes');
  });

  it('reports all invalid fields at once', async () => {
    const res = await post('/api/transactions', { type: 'x', amountCents: 'a', categoryId: 'b', date: 'c', description: '' });
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      'amountCents',
      'categoryId',
      'date',
      'description',
      'type',
    ]);
  });

  it('string, zero, negative and float categoryId -> 400 categoryId', async () => {
    for (const categoryId of ['1', 0, -1, 1.5]) {
      expectError(await create({ categoryId }), 400, 'VALIDATION_ERROR', 'categoryId');
    }
  });

  it('PATCH: type only -> 400 categoryId; notes null clears; unrelated PATCH keeps notes; failures do not persist', async () => {
    const t = (await create({ notes: 'keep' })).body;
    expectError(await patch(`/api/transactions/${t.id}`, { type: 'income' }), 400, 'VALIDATION_ERROR', 'categoryId');
    expectError(await patch(`/api/transactions/${t.id}`, { notes: 'x'.repeat(501) }), 400, 'VALIDATION_ERROR', 'notes');
    expect((await patch(`/api/transactions/${t.id}`, { amountCents: 5 })).body.notes).toBe('keep');
    expect((await patch(`/api/transactions/${t.id}`, { notes: null })).body.notes).toBeNull();
    expectError(await patch(`/api/transactions/${t.id}`, { categoryId: null }), 400, 'VALIDATION_ERROR', 'categoryId');
    const after = (await request(ctx.app).get(`/api/transactions/${t.id}`)).body;
    expect(after).toMatchObject({ type: 'expense', categoryId: exp.id, amountCents: 5, notes: null });
  });

  it('PATCH: moving to another category of the same type works and createdAt is stable', async () => {
    const other = await addCategory(ctx.app, { name: 'Other' });
    const t = (await create({})).body;
    const res = await patch(`/api/transactions/${t.id}`, { categoryId: other.id });
    expect(res.status).toBe(200);
    expect(res.body.categoryId).toBe(other.id);
    expect(res.body.createdAt).toBe(t.createdAt);
  });

  it('PATCH on a missing id is 404 even with an invalid body', async () => {
    expectError(await patch('/api/transactions/999', { amountCents: -1 }), 404, 'NOT_FOUND');
  });
});

describe('spec 4.4 list filters and export', () => {
  let exp: { id: number };
  beforeEach(async () => {
    exp = await addCategory(ctx.app, { name: 'Food' });
  });

  it('q matches description or notes, with literal % _ backslash and quotes', async () => {
    await addTransaction(ctx.app, exp.id, { description: '100% juice', notes: null });
    await addTransaction(ctx.app, exp.id, { description: 'snake_case', notes: 'a\\b' });
    await addTransaction(ctx.app, exp.id, { description: 'plain', notes: "it's NOTE" });
    const q = async (s: string) => (await request(ctx.app).get('/api/transactions').query({ q: s })).body;
    expect((await q('%')).total).toBe(1);
    expect((await q('_')).total).toBe(1);
    expect((await q('\\')).total).toBe(1);
    expect((await q("'s note")).total).toBe(1);
    expect((await q("'; DROP TABLE transactions;--")).total).toBe(0);
    expect((await q('PLAIN')).total).toBe(1);
    expect((await request(ctx.app).get('/api/transactions')).body.total).toBe(3);
  });

  it('q is case-insensitive for non-ASCII letters', async () => {
    await addTransaction(ctx.app, exp.id, { description: 'Café Crème'.normalize('NFC') });
    const res = await request(ctx.app).get('/api/transactions').query({ q: 'CRÈME' });
    expect(res.body.total).toBe(1);
  });

  it('ties are broken by id descending for every sort, also across pages', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) ids.push((await addTransaction(ctx.app, exp.id, { date: '2026-03-10', amountCents: 500 })).id);
    for (const sort of ['date', '-date', 'amount', '-amount']) {
      const pages = [];
      for (const p of [1, 2, 3]) pages.push(await request(ctx.app).get(`/api/transactions?sort=${sort}&pageSize=2&page=${p}`));
      const got = pages.flatMap((r) => r.body.data).map((t: { id: number }) => t.id);
      expect(got, sort).toEqual([...ids].reverse());
    }
  });

  it('total ignores pagination; a page beyond the end is empty with the right total; pageSize 100 ok, 101 rejected', async () => {
    for (let i = 0; i < 7; i++) await addTransaction(ctx.app, exp.id);
    const res = await request(ctx.app).get('/api/transactions?page=9&pageSize=3');
    expect(res.body).toEqual({ data: [], page: 9, pageSize: 3, total: 7 });
    const max = await request(ctx.app).get('/api/transactions?pageSize=100');
    expect(max.status).toBe(200);
    expect(max.body.pageSize).toBe(100);
    expectError(await request(ctx.app).get('/api/transactions?pageSize=101'), 400, 'VALIDATION_ERROR', 'pageSize');
    expectError(await request(ctx.app).get('/api/transactions?page=0'), 400, 'VALIDATION_ERROR', 'page');
  });

  it('from == to returns that single day; amount bounds are inclusive', async () => {
    await addTransaction(ctx.app, exp.id, { date: '2026-03-09', amountCents: 99 });
    await addTransaction(ctx.app, exp.id, { date: '2026-03-10', amountCents: 100 });
    await addTransaction(ctx.app, exp.id, { date: '2026-03-11', amountCents: 101 });
    expect((await request(ctx.app).get('/api/transactions?from=2026-03-10&to=2026-03-10')).body.total).toBe(1);
    expect((await request(ctx.app).get('/api/transactions?minAmount=100&maxAmount=100')).body.total).toBe(1);
  });

  it('repeated query params are rejected with 400 rather than crashing', async () => {
    const res = await request(ctx.app).get('/api/transactions?type=expense&type=income');
    expect(res.status).toBe(400);
  });

  it('CSV: honours q, amount filters and sort; CR/LF/quotes/commas quoted; amounts always 2 decimals', async () => {
    const c = await addCategory(ctx.app, { name: 'Line\nBreak' });
    await addTransaction(ctx.app, exp.id, { description: 'alpha', amountCents: 100000000, date: '2026-03-01' });
    await addTransaction(ctx.app, c.id, { description: 'a"b', notes: 'x\r\ny,z', amountCents: 7, date: '2026-03-02' });
    await addTransaction(ctx.app, exp.id, { description: 'zzz', amountCents: 10, date: '2026-03-03' });
    const res = await request(ctx.app).get('/api/transactions/export.csv?q=a&minAmount=7&maxAmount=100000000&sort=amount');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.text).toBe(
      [
        'id,date,type,category,description,amount,notes',
        '2,2026-03-02,expense,"Line\nBreak","a""b",0.07,"x\r\ny,z"',
        '1,2026-03-01,expense,Food,alpha,1000000.00,',
      ].join('\r\n'),
    );
  });
});

describe('spec 4.5 budgets', () => {
  it('percentUsed rounds to 1 decimal and over-budget gives negative remaining', async () => {
    const c = await addCategory(ctx.app, { name: 'A' });
    const cases: [number, number, number][] = [
      [1, 3, 33.3],
      [2, 3, 66.7],
      [1, 8, 12.5],
      [7, 1000, 0.7],
      [3, 2, 150],
    ];
    let m = 1;
    for (const [spent, limit, pct] of cases) {
      const month = `2025-${String(m++).padStart(2, '0')}`;
      await post('/api/budgets', { categoryId: c.id, month, limitCents: limit });
      await addTransaction(ctx.app, c.id, { amountCents: spent, date: `${month}-15` });
      const [b] = (await request(ctx.app).get(`/api/budgets?month=${month}`)).body;
      expect(b.percentUsed, `${spent}/${limit}`).toBe(pct);
      expect(b.remainingCents).toBe(limit - spent);
    }
  });

  it('month boundaries: first and last day counted, adjacent months not (leap February)', async () => {
    const c = await addCategory(ctx.app, { name: 'A' });
    await post('/api/budgets', { categoryId: c.id, month: '2024-02', limitCents: 1000 });
    for (const date of ['2024-01-31', '2024-02-01', '2024-02-29', '2024-03-01']) await addTransaction(ctx.app, c.id, { amountCents: 10, date });
    const [b] = (await request(ctx.app).get('/api/budgets?month=2024-02')).body;
    expect(b.spentCents).toBe(20);
  });

  it('validates POST month and limit, and PATCH limit bounds', async () => {
    const c = await addCategory(ctx.app, { name: 'A' });
    for (const month of ['2026-13', '2026-00', '2026-1', '2026-03-01', 202603, null]) {
      expectError(await post('/api/budgets', { categoryId: c.id, month, limitCents: 100 }), 400, 'VALIDATION_ERROR', 'month');
    }
    for (const limitCents of [0, 100000001, 1.5, '5', null]) {
      expectError(await post('/api/budgets', { categoryId: c.id, month: '2026-03', limitCents }), 400, 'VALIDATION_ERROR', 'limitCents');
    }
    const ok = await post('/api/budgets', { categoryId: c.id, month: '2026-03', limitCents: 100000000 });
    expect(ok.status).toBe(201);
    expect((await patch(`/api/budgets/${ok.body.id}`, { limitCents: 1 })).body.limitCents).toBe(1);
    expectError(await patch(`/api/budgets/${ok.body.id}`, { limitCents: 100000001 }), 400, 'VALIDATION_ERROR', 'limitCents');
    expectError(await patch('/api/budgets/999', { limitCents: 5 }), 404, 'NOT_FOUND');
  });

  it('PATCH ignores attempts to change categoryId or month', async () => {
    const a = await addCategory(ctx.app, { name: 'A' });
    const b = await addCategory(ctx.app, { name: 'B' });
    const bud = (await post('/api/budgets', { categoryId: a.id, month: '2026-03', limitCents: 100 })).body;
    const res = await patch(`/api/budgets/${bud.id}`, { limitCents: 200, categoryId: b.id, month: '2026-04' });
    expect(res.body).toMatchObject({ categoryId: a.id, month: '2026-03', limitCents: 200 });
  });

  it('uniqueness is per category and month', async () => {
    const a = await addCategory(ctx.app, { name: 'A' });
    expect((await post('/api/budgets', { categoryId: a.id, month: '2026-03', limitCents: 1 })).status).toBe(201);
    expectError(await post('/api/budgets', { categoryId: a.id, month: '2026-03', limitCents: 2 }), 409, 'CONFLICT');
    expect((await post('/api/budgets', { categoryId: a.id, month: '2026-04', limitCents: 1 })).status).toBe(201);
  });
});

describe('spec 4.6 summary', () => {
  it('byCategory: expense only, no zero-spend or other months, total desc then name; budgets mirror /api/budgets', async () => {
    const b = await addCategory(ctx.app, { name: 'beta' });
    const a = await addCategory(ctx.app, { name: 'Alpha' });
    const z = await addCategory(ctx.app, { name: 'Zero' });
    const big = await addCategory(ctx.app, { name: 'Big' });
    const pay = await addCategory(ctx.app, { name: 'Pay', type: 'income' });
    await addTransaction(ctx.app, b.id, { amountCents: 500, date: '2026-03-31' });
    await addTransaction(ctx.app, a.id, { amountCents: 500, date: '2026-03-01' });
    await addTransaction(ctx.app, big.id, { amountCents: 900, date: '2026-03-15' });
    await addTransaction(ctx.app, z.id, { amountCents: 50, date: '2026-04-01' });
    await addTransaction(ctx.app, pay.id, { type: 'income', amountCents: 7000, date: '2026-03-15' });
    for (const [c, l] of [
      [z, 10],
      [b, 1000],
      [a, 1000],
      [big, 100],
    ] as const) {
      await post('/api/budgets', { categoryId: c.id, month: '2026-03', limitCents: l });
    }
    const s = (await request(ctx.app).get('/api/summary?month=2026-03')).body;
    expect(s.byCategory.map((x: { name: string }) => x.name)).toEqual(['Big', 'Alpha', 'beta']);
    expect(s).toMatchObject({ incomeCents: 7000, expenseCents: 1900, netCents: 5100 });
    expect(Object.keys(s.byCategory[0]).sort()).toEqual(['categoryId', 'color', 'name', 'totalCents']);
    const list = (await request(ctx.app).get('/api/budgets?month=2026-03')).body;
    expect(s.budgets).toEqual(
      list.map((x: Record<string, unknown>) => ({
        budgetId: x.id,
        categoryId: x.categoryId,
        limitCents: x.limitCents,
        spentCents: x.spentCents,
        percentUsed: x.percentUsed,
      })),
    );
    expect(s.budgets.map((x: { categoryId: number }) => x.categoryId)).toEqual([a.id, b.id, big.id, z.id]);
    expect(s.budgets.find((x: { categoryId: number }) => x.categoryId === big.id).percentUsed).toBe(900);
  });

  it('netCents can be negative', async () => {
    const e = await addCategory(ctx.app);
    await addTransaction(ctx.app, e.id, { amountCents: 300, date: '2026-03-02' });
    expect((await request(ctx.app).get('/api/summary?month=2026-03')).body.netCents).toBe(-300);
  });

  it('trend: default 6 months across a year boundary with data, zero-filled, oldest first', async () => {
    const e = await addCategory(ctx.app);
    const i = await addCategory(ctx.app, { name: 'Pay', type: 'income' });
    await addTransaction(ctx.app, e.id, { amountCents: 100, date: '2025-09-30' });
    await addTransaction(ctx.app, e.id, { amountCents: 200, date: '2025-12-31' });
    await addTransaction(ctx.app, i.id, { type: 'income', amountCents: 300, date: '2026-01-01' });
    await addTransaction(ctx.app, e.id, { amountCents: 999, date: '2025-08-31' });
    await addTransaction(ctx.app, e.id, { amountCents: 999, date: '2026-03-01' });
    const res = await request(ctx.app).get('/api/summary/trend?end=2026-02');
    expect(res.body).toEqual([
      { month: '2025-09', incomeCents: 0, expenseCents: 100 },
      { month: '2025-10', incomeCents: 0, expenseCents: 0 },
      { month: '2025-11', incomeCents: 0, expenseCents: 0 },
      { month: '2025-12', incomeCents: 0, expenseCents: 200 },
      { month: '2026-01', incomeCents: 300, expenseCents: 0 },
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
    ]);
    const six = await request(ctx.app).get('/api/summary/trend?end=2026-02&months=6');
    expect(six.body).toEqual(res.body);
  });

  it.each(['0', '25', '-1', '1.5', 'x', '1e1'])('trend months=%s -> 400 on months', async (m) => {
    expectError(await request(ctx.app).get(`/api/summary/trend?end=2026-02&months=${m}`), 400, 'VALIDATION_ERROR', 'months');
  });

  it('trend months=24 returns 24 entries and months=1 only the end month', async () => {
    expect((await request(ctx.app).get('/api/summary/trend?end=2026-02&months=24')).body).toHaveLength(24);
    expect((await request(ctx.app).get('/api/summary/trend?end=2026-02&months=1')).body).toEqual([
      { month: '2026-02', incomeCents: 0, expenseCents: 0 },
    ]);
  });
});

describe('spec 6 integrity', () => {
  it('foreign keys are enforced on the connection', () => {
    expect(() =>
      ctx.db.exec("INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (99,'2026-03',1,'x','x')"),
    ).toThrow(/FOREIGN KEY/i);
  });

  it('500 response never leaks stack, paths or SQL', async () => {
    ctx.db.close();
    const res = await request(ctx.app).get('/api/categories');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
  });

  it('SQL injection in path, query and body is inert', async () => {
    const c = await post('/api/categories', { name: "x'); DROP TABLE categories;--", type: 'expense', color: '#000000' });
    expect(c.status).toBe(201);
    expect((await request(ctx.app).get('/api/categories')).body).toHaveLength(1);
    expectError(await request(ctx.app).get('/api/categories/1 OR 1=1'), 404, 'NOT_FOUND');
    expect((await request(ctx.app).get('/api/transactions').query({ q: "' OR '1'='1" })).body.total).toBe(0);
  });
});
