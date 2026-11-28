import { describe, expect, it } from 'vitest';
import { makeCategory, makeTx, setup } from './helpers.js';

const fieldsOf = (res: { body: { error: { details: { field: string }[] } } }): string[] =>
  res.body.error.details.map((d) => d.field).sort();

describe('POST /api/transactions', () => {
  it('creates a transaction with defaults', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const res = await ctx.api.post('/api/transactions').send({
      type: 'expense',
      amountCents: 1250,
      categoryId: cat.id,
      date: '2026-03-05',
      description: '  Lunch  ',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 1,
      type: 'expense',
      amountCents: 1250,
      categoryId: cat.id,
      date: '2026-03-05',
      description: 'Lunch',
      notes: null,
    });
  });

  it('stores notes, turning empty or blank notes into null', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    expect((await makeTx(ctx, cat.id, { notes: 'with tip' })).notes).toBe('with tip');
    expect((await makeTx(ctx, cat.id, { notes: '' })).notes).toBeNull();
    expect((await makeTx(ctx, cat.id, { notes: '   ' })).notes).toBeNull();
    expect((await makeTx(ctx, cat.id, { notes: null })).notes).toBeNull();
    expect((await makeTx(ctx, cat.id, { notes: 'n'.repeat(500) })).notes).toHaveLength(500);
  });

  it('reports every invalid field', async () => {
    const ctx = setup();
    const res = await ctx.api.post('/api/transactions').send({
      type: 'bad',
      amountCents: 12.5,
      categoryId: 'x',
      date: '2026-02-30',
      description: ' ',
      notes: 'n'.repeat(501),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(fieldsOf(res)).toEqual(['amountCents', 'categoryId', 'date', 'description', 'notes', 'type']);
  });

  it('reports all fields as required for an empty body', async () => {
    const { api } = setup();
    const res = await api.post('/api/transactions').send({});
    expect(fieldsOf(res)).toEqual(['amountCents', 'categoryId', 'date', 'description', 'type']);
  });

  it.each([
    [0],
    [-5],
    [100000001],
    [1.5],
    ['100'],
    [null],
  ])('rejects amountCents %j', async (amountCents) => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const res = await ctx.api.post('/api/transactions').send({
      type: 'expense', amountCents, categoryId: cat.id, date: '2026-03-01', description: 'x',
    });
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(['amountCents']);
  });

  it('accepts the amount boundaries', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    expect((await makeTx(ctx, cat.id, { amountCents: 1 })).amountCents).toBe(1);
    expect((await makeTx(ctx, cat.id, { amountCents: 100000000 })).amountCents).toBe(100000000);
  });

  it.each([['2026-02-30'], ['2026-13-01'], ['2026-1-1'], ['20260301'], ['2026-04-31'], ['not a date']])(
    'rejects date %s',
    async (date) => {
      const ctx = setup();
      const cat = await makeCategory(ctx, 'Food');
      const res = await ctx.api.post('/api/transactions').send({
        type: 'expense', amountCents: 100, categoryId: cat.id, date, description: 'x',
      });
      expect(res.status).toBe(400);
      expect(fieldsOf(res)).toEqual(['date']);
    },
  );

  it('accepts a leap day and rejects a non-leap one', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    expect((await makeTx(ctx, cat.id, { date: '2024-02-29' })).date).toBe('2024-02-29');
    const res = await ctx.api.post('/api/transactions').send({
      type: 'expense', amountCents: 100, categoryId: cat.id, date: '2025-02-29', description: 'x',
    });
    expect(res.status).toBe(400);
  });

  it('enforces description length', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    expect((await makeTx(ctx, cat.id, { description: 'd'.repeat(120) })).description).toHaveLength(120);
    const res = await ctx.api.post('/api/transactions').send({
      type: 'expense', amountCents: 100, categoryId: cat.id, date: '2026-03-01', description: 'd'.repeat(121),
    });
    expect(fieldsOf(res)).toEqual(['description']);
  });

  it('rejects a non-existent category and a type mismatch with details on categoryId', async () => {
    const ctx = setup();
    const income = await makeCategory(ctx, 'Salary', 'income');
    const missing = await ctx.api.post('/api/transactions').send({
      type: 'expense', amountCents: 100, categoryId: 999, date: '2026-03-01', description: 'x',
    });
    expect(missing.status).toBe(400);
    expect(fieldsOf(missing)).toEqual(['categoryId']);
    const mismatch = await ctx.api.post('/api/transactions').send({
      type: 'expense', amountCents: 100, categoryId: income.id, date: '2026-03-01', description: 'x',
    });
    expect(mismatch.status).toBe(400);
    expect(fieldsOf(mismatch)).toEqual(['categoryId']);
  });
});

describe('GET/PATCH/DELETE /api/transactions/:id', () => {
  it('gets one and returns 404 for unknown or non-numeric ids', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const tx = await makeTx(ctx, cat.id);
    expect((await ctx.api.get(`/api/transactions/${tx.id}`)).body.id).toBe(tx.id);
    for (const id of ['999', 'abc', '0', '-3']) {
      const res = await ctx.api.get(`/api/transactions/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect((await ctx.api.patch('/api/transactions/999').send({})).status).toBe(404);
    expect((await ctx.api.delete('/api/transactions/abc')).status).toBe(404);
  });

  it('patches a subset of fields and refreshes updatedAt', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const tx = await makeTx(ctx, cat.id, { notes: 'keep me' });
    await new Promise((r) => setTimeout(r, 5));
    const res = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ amountCents: 4321, description: 'New' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amountCents: 4321, description: 'New', notes: 'keep me', date: '2026-03-10' });
    expect(res.body.updatedAt > res.body.createdAt).toBe(true);
    const cleared = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ notes: null });
    expect(cleared.body.notes).toBeNull();
  });

  it('validates the merged record on PATCH', async () => {
    const ctx = setup();
    const expense = await makeCategory(ctx, 'Food');
    const income = await makeCategory(ctx, 'Salary', 'income');
    const tx = await makeTx(ctx, expense.id);

    const typeOnly = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ type: 'income' });
    expect(typeOnly.status).toBe(400);
    expect(fieldsOf(typeOnly)).toEqual(['categoryId']);

    const both = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ type: 'income', categoryId: income.id });
    expect(both.status).toBe(200);
    expect(both.body).toMatchObject({ type: 'income', categoryId: income.id });

    const catOnly = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ categoryId: expense.id });
    expect(catOnly.status).toBe(400);

    const bad = await ctx.api.patch(`/api/transactions/${tx.id}`).send({ date: '2026-02-30', amountCents: 0 });
    expect(fieldsOf(bad)).toEqual(['amountCents', 'date']);
  });

  it('deletes with 204 and no body', async () => {
    const ctx = setup();
    const cat = await makeCategory(ctx, 'Food');
    const tx = await makeTx(ctx, cat.id);
    const res = await ctx.api.delete(`/api/transactions/${tx.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect((await ctx.api.get(`/api/transactions/${tx.id}`)).status).toBe(404);
  });
});

describe('GET /api/transactions (list)', () => {
  async function seeded() {
    const ctx = setup();
    const food = await makeCategory(ctx, 'Food');
    const fun = await makeCategory(ctx, 'Fun');
    const pay = await makeCategory(ctx, 'Pay', 'income');
    await makeTx(ctx, food.id, { date: '2026-01-10', amountCents: 500, description: 'Coffee beans', notes: 'Fair trade' });
    await makeTx(ctx, food.id, { date: '2026-02-10', amountCents: 2500, description: 'Dinner' });
    await makeTx(ctx, fun.id, { date: '2026-02-10', amountCents: 2500, description: 'Cinema', notes: 'popcorn DINNER combo' });
    await makeTx(ctx, fun.id, { date: '2026-03-15', amountCents: 9000, description: 'Concert' });
    await makeTx(ctx, pay.id, { type: 'income', date: '2026-03-01', amountCents: 300000, description: 'Salary' });
    return { ctx, food, fun, pay };
  }

  it('defaults to -date with id-descending ties and paginates with defaults', async () => {
    const { ctx } = await seeded();
    const res = await ctx.api.get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(res.body.data.map((t: { description: string }) => t.description)).toEqual([
      'Concert', 'Salary', 'Cinema', 'Dinner', 'Coffee beans',
    ]);
  });

  it('sorts by date, amount and -amount with id-descending tiebreak', async () => {
    const { ctx } = await seeded();
    const desc = (r: { body: { data: { description: string }[] } }) => r.body.data.map((t) => t.description);
    expect(desc(await ctx.api.get('/api/transactions?sort=date'))).toEqual([
      'Coffee beans', 'Cinema', 'Dinner', 'Salary', 'Concert',
    ]);
    expect(desc(await ctx.api.get('/api/transactions?sort=amount'))).toEqual([
      'Coffee beans', 'Cinema', 'Dinner', 'Concert', 'Salary',
    ]);
    expect(desc(await ctx.api.get('/api/transactions?sort=-amount'))).toEqual([
      'Salary', 'Concert', 'Cinema', 'Dinner', 'Coffee beans',
    ]);
  });

  it('filters by type, categoryId, date range, amount range', async () => {
    const { ctx, food } = await seeded();
    expect((await ctx.api.get('/api/transactions?type=income')).body.total).toBe(1);
    const byCat = await ctx.api.get(`/api/transactions?categoryId=${food.id}`);
    expect(byCat.body.total).toBe(2);
    const range = await ctx.api.get('/api/transactions?from=2026-02-10&to=2026-03-01');
    expect(range.body.total).toBe(3);
    const amount = await ctx.api.get('/api/transactions?minAmount=500&maxAmount=2500');
    expect(amount.body.total).toBe(3);
    const none = await ctx.api.get('/api/transactions?categoryId=12345');
    expect(none.body).toMatchObject({ data: [], total: 0 });
  });

  it('searches description or notes case-insensitively and treats % and _ literally', async () => {
    const { ctx } = await seeded();
    const q = await ctx.api.get('/api/transactions?q=dinner&sort=amount');
    expect(q.body.data.map((t: { description: string }) => t.description)).toEqual(['Cinema', 'Dinner']);
    expect((await ctx.api.get('/api/transactions?q=FAIR')).body.total).toBe(1);
    expect((await ctx.api.get('/api/transactions?q=%25')).body.total).toBe(0);
    expect((await ctx.api.get('/api/transactions?q=_')).body.total).toBe(0);
    expect((await ctx.api.get('/api/transactions?q=')).body.total).toBe(5);
  });

  it('paginates, including a page beyond the end', async () => {
    const { ctx } = await seeded();
    const p2 = await ctx.api.get('/api/transactions?pageSize=2&page=2');
    expect(p2.body).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(p2.body.data).toHaveLength(2);
    const p3 = await ctx.api.get('/api/transactions?pageSize=2&page=3');
    expect(p3.body.data).toHaveLength(1);
    const beyond = await ctx.api.get('/api/transactions?pageSize=2&page=99');
    expect(beyond.status).toBe(200);
    expect(beyond.body).toEqual({ data: [], page: 99, pageSize: 2, total: 5 });
  });

  it.each([
    ['type=other', 'type'],
    ['categoryId=abc', 'categoryId'],
    ['categoryId=0', 'categoryId'],
    ['from=2026-02-30', 'from'],
    ['to=yesterday', 'to'],
    ['from=2026-03-02&to=2026-03-01', 'from'],
    ['minAmount=1.5', 'minAmount'],
    ['maxAmount=abc', 'maxAmount'],
    ['minAmount=10&maxAmount=5', 'minAmount'],
    ['sort=price', 'sort'],
    ['page=0', 'page'],
    ['page=x', 'page'],
    ['pageSize=0', 'pageSize'],
    ['pageSize=101', 'pageSize'],
    ['type=a&type=b', 'type'],
    ['q[a]=1', 'q'],
  ])('rejects invalid query %s', async (qs, field) => {
    const { ctx } = await seeded();
    const res = await ctx.api.get(`/api/transactions?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
  });

  it('reports several invalid query params together', async () => {
    const { ctx } = await seeded();
    const res = await ctx.api.get('/api/transactions?sort=zzz&pageSize=0&from=nope');
    expect(fieldsOf(res)).toEqual(['from', 'pageSize', 'sort']);
  });

  it('accepts pageSize 100', async () => {
    const { ctx } = await seeded();
    expect((await ctx.api.get('/api/transactions?pageSize=100')).status).toBe(200);
  });
});

describe('GET /api/transactions/export.csv', () => {
  it('exports with the exact header, quoting and filters', async () => {
    const ctx = setup();
    const food = await makeCategory(ctx, 'Food, Drink');
    const pay = await makeCategory(ctx, 'Pay', 'income');
    await makeTx(ctx, food.id, {
      date: '2026-03-02', amountCents: 1250, description: 'Lunch, with "friends"', notes: 'line1\nline2',
    });
    await makeTx(ctx, food.id, { date: '2026-03-01', amountCents: 5, description: 'Gum' });
    await makeTx(ctx, pay.id, { type: 'income', date: '2026-03-03', amountCents: 100000, description: 'Salary' });

    const res = await ctx.api.get('/api/transactions/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toBe('attachment; filename="transactions.csv"');
    expect(res.text).toBe(
      'id,date,type,category,description,amount,notes\r\n' +
        '3,2026-03-03,income,Pay,Salary,1000.00,\r\n' +
        '1,2026-03-02,expense,"Food, Drink","Lunch, with ""friends""",12.50,"line1\nline2"\r\n' +
        '2,2026-03-01,expense,"Food, Drink",Gum,0.05,\r\n',
    );

    const filtered = await ctx.api.get('/api/transactions/export.csv?type=income');
    expect(filtered.text).toBe(
      'id,date,type,category,description,amount,notes\r\n3,2026-03-03,income,Pay,Salary,1000.00,\r\n',
    );
    const sorted = await ctx.api.get('/api/transactions/export.csv?sort=date&from=2026-03-01&to=2026-03-02');
    expect(sorted.text.split('\r\n')[1]).toMatch(/^2,2026-03-01/);
  });

  it('returns only the header when nothing matches, ignores pagination, and validates filters', async () => {
    const ctx = setup();
    const empty = await ctx.api.get('/api/transactions/export.csv');
    expect(empty.status).toBe(200);
    expect(empty.text).toBe('id,date,type,category,description,amount,notes\r\n');

    const cat = await makeCategory(ctx, 'Food');
    for (let i = 0; i < 25; i++) await makeTx(ctx, cat.id);
    const all = await ctx.api.get('/api/transactions/export.csv?pageSize=2');
    expect(all.text.trim().split('\r\n')).toHaveLength(26);

    const bad = await ctx.api.get('/api/transactions/export.csv?from=bad');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
  });
});
