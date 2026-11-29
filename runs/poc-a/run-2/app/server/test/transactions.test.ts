import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
let food: { id: number };
let salary: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  food = await createCategory(ctx, 'Food', 'expense');
  salary = await createCategory(ctx, 'Salary', 'income', '#16a34a');
});

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    type: 'expense',
    amountCents: 1250,
    categoryId: food.id,
    date: '2026-03-10',
    description: 'Lunch',
    ...overrides,
  };
}

function detailFields(error: { details?: unknown[] }): string[] {
  return (error.details as { field: string }[]).map((d) => d.field);
}

describe('POST /api/transactions', () => {
  it('creates a transaction with defaults', async () => {
    const res = await ctx.api.post('/api/transactions').send(validBody({ description: '  Lunch  ', junk: 1 }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'expense',
      amountCents: 1250,
      categoryId: food.id,
      date: '2026-03-10',
      description: 'Lunch',
      notes: null,
    });
    expect(res.body).not.toHaveProperty('junk');
    expect(typeof res.body.createdAt).toBe('string');
  });

  it('stores notes', async () => {
    const res = await ctx.api.post('/api/transactions').send(validBody({ notes: 'with friends' }));
    expect(res.body.notes).toBe('with friends');
  });

  it('accepts boundary amounts', async () => {
    expect((await ctx.api.post('/api/transactions').send(validBody({ amountCents: 1 }))).status).toBe(201);
    expect((await ctx.api.post('/api/transactions').send(validBody({ amountCents: 100000000 }))).status).toBe(201);
  });

  it.each([
    ['zero amount', { amountCents: 0 }, 'amountCents'],
    ['negative amount', { amountCents: -5 }, 'amountCents'],
    ['too large amount', { amountCents: 100000001 }, 'amountCents'],
    ['float amount', { amountCents: 12.5 }, 'amountCents'],
    ['string amount', { amountCents: '1250' }, 'amountCents'],
    ['boolean amount', { amountCents: true }, 'amountCents'],
    ['null amount', { amountCents: null }, 'amountCents'],
    ['bad type', { type: 'transfer' }, 'type'],
    ['string categoryId', { categoryId: String(1) }, 'categoryId'],
    ['float categoryId', { categoryId: 1.5 }, 'categoryId'],
    ['non-date', { date: 'yesterday' }, 'date'],
    ['impossible date', { date: '2026-02-30' }, 'date'],
    ['month 13', { date: '2026-13-01' }, 'date'],
    ['no-padding date', { date: '2026-3-1' }, 'date'],
    ['timestamp date', { date: '2026-03-10T00:00:00Z' }, 'date'],
    ['numeric date', { date: 20260310 }, 'date'],
    ['blank description', { description: '   ' }, 'description'],
    ['long description', { description: 'd'.repeat(121) }, 'description'],
    ['long notes', { notes: 'n'.repeat(501) }, 'notes'],
    ['non-string notes', { notes: 5 }, 'notes'],
  ])('rejects %s', async (_label, overrides, field) => {
    const res = await ctx.api.post('/api/transactions').send(validBody(overrides));
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(error)).toContain(field);
  });

  it('accepts a leap day and rejects a non-leap one', async () => {
    expect((await ctx.api.post('/api/transactions').send(validBody({ date: '2028-02-29' }))).status).toBe(201);
    expectError(await ctx.api.post('/api/transactions').send(validBody({ date: '2027-02-29' })), 400, 'VALIDATION_ERROR');
  });

  it('reports every invalid field at once', async () => {
    const res = await ctx.api.post('/api/transactions').send({});
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(error)).toEqual(
      expect.arrayContaining(['type', 'amountCents', 'categoryId', 'date', 'description']),
    );
  });

  it('rejects a type/category mismatch with details field categoryId', async () => {
    const res = await ctx.api.post('/api/transactions').send(validBody({ type: 'income' }));
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(error)).toEqual(['categoryId']);
  });

  it('rejects a non-existent category with details field categoryId', async () => {
    const res = await ctx.api.post('/api/transactions').send(validBody({ categoryId: 9999 }));
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(error)).toEqual(['categoryId']);
  });
});

describe('GET/PATCH/DELETE /api/transactions/:id', () => {
  it('gets a transaction by id and 404s for bad ids', async () => {
    const t = await createTransaction(ctx, food.id);
    const ok = await ctx.api.get(`/api/transactions/${t.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.id).toBe(t.id);
    for (const id of ['9999', 'abc', '-3', '2.5']) {
      expectError(await ctx.api.get(`/api/transactions/${id}`), 404, 'NOT_FOUND');
    }
  });

  it('patches a subset of fields', async () => {
    const t = await createTransaction(ctx, food.id, { notes: 'orig' });
    const res = await ctx.api.patch(`/api/transactions/${t.id}`).send({ amountCents: 2000, description: ' Dinner ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amountCents: 2000, description: 'Dinner', notes: 'orig', date: '2026-03-15' });
  });

  it('clears notes with null', async () => {
    const t = await createTransaction(ctx, food.id, { notes: 'orig' });
    const res = await ctx.api.patch(`/api/transactions/${t.id}`).send({ notes: null });
    expect(res.body.notes).toBeNull();
  });

  it('allows changing type together with a matching category', async () => {
    const t = await createTransaction(ctx, food.id);
    const res = await ctx.api.patch(`/api/transactions/${t.id}`).send({ type: 'income', categoryId: salary.id });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ type: 'income', categoryId: salary.id });
  });

  it('rejects changing type without a matching category (validates the resulting record)', async () => {
    const t = await createTransaction(ctx, food.id);
    const res = await ctx.api.patch(`/api/transactions/${t.id}`).send({ type: 'income' });
    expect(detailFields(expectError(res, 400, 'VALIDATION_ERROR'))).toEqual(['categoryId']);
    expect((await ctx.api.get(`/api/transactions/${t.id}`)).body.type).toBe('expense');
  });

  it('rejects moving to a category of the other type', async () => {
    const t = await createTransaction(ctx, food.id);
    const res = await ctx.api.patch(`/api/transactions/${t.id}`).send({ categoryId: salary.id });
    expect(detailFields(expectError(res, 400, 'VALIDATION_ERROR'))).toEqual(['categoryId']);
  });

  it('rejects invalid patch values and 404s for a missing transaction', async () => {
    const t = await createTransaction(ctx, food.id);
    expectError(await ctx.api.patch(`/api/transactions/${t.id}`).send({ amountCents: '5' }), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.patch(`/api/transactions/${t.id}`).send({ date: '2026-02-30' }), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.patch('/api/transactions/4242').send({ amountCents: 5 }), 404, 'NOT_FOUND');
  });

  it('deletes with 204 then 404s', async () => {
    const t = await createTransaction(ctx, food.id);
    const res = await ctx.api.delete(`/api/transactions/${t.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await ctx.api.delete(`/api/transactions/${t.id}`), 404, 'NOT_FOUND');
    expectError(await ctx.api.delete('/api/transactions/nope'), 404, 'NOT_FOUND');
  });
});

describe('GET /api/transactions (list)', () => {
  beforeEach(async () => {
    const other = await createCategory(ctx, 'Fun', 'expense');
    await createTransaction(ctx, food.id, { date: '2026-01-05', amountCents: 500, description: 'Coffee beans' });
    await createTransaction(ctx, food.id, { date: '2026-02-10', amountCents: 2500, description: 'Groceries', notes: 'Weekly SHOP' });
    await createTransaction(ctx, other.id, { date: '2026-02-10', amountCents: 1500, description: 'Cinema' });
    await createTransaction(ctx, salary.id, { type: 'income', date: '2026-02-01', amountCents: 300000, description: 'Pay' });
    await createTransaction(ctx, food.id, { date: '2026-03-20', amountCents: 800, description: '100% organic_milk' });
  });

  it('returns the envelope with defaults (sorted -date, id desc tie-break)', async () => {
    const res = await ctx.api.get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(res.body.data.map((t: { description: string }) => t.description)).toEqual([
      '100% organic_milk',
      'Cinema', // same date as Groceries but created later => higher id first
      'Groceries',
      'Pay',
      'Coffee beans',
    ]);
  });

  it('sorts ascending by date with id-desc tie-break', async () => {
    const res = await ctx.api.get('/api/transactions?sort=date');
    expect(res.body.data.map((t: { description: string }) => t.description)).toEqual([
      'Coffee beans',
      'Pay',
      'Cinema',
      'Groceries',
      '100% organic_milk',
    ]);
  });

  it('sorts by amount both ways', async () => {
    const asc = await ctx.api.get('/api/transactions?sort=amount');
    expect(asc.body.data.map((t: { amountCents: number }) => t.amountCents)).toEqual([500, 800, 1500, 2500, 300000]);
    const desc = await ctx.api.get('/api/transactions?sort=-amount');
    expect(desc.body.data.map((t: { amountCents: number }) => t.amountCents)).toEqual([300000, 2500, 1500, 800, 500]);
  });

  it('filters by type and category', async () => {
    expect((await ctx.api.get('/api/transactions?type=income')).body.total).toBe(1);
    expect((await ctx.api.get(`/api/transactions?categoryId=${food.id}`)).body.total).toBe(3);
    expect((await ctx.api.get(`/api/transactions?categoryId=${food.id}&type=income`)).body.total).toBe(0);
  });

  it('filters by inclusive date range', async () => {
    const res = await ctx.api.get('/api/transactions?from=2026-02-01&to=2026-02-10');
    expect(res.body.total).toBe(3);
    expect((await ctx.api.get('/api/transactions?from=2026-03-20')).body.total).toBe(1);
    expect((await ctx.api.get('/api/transactions?to=2026-01-05')).body.total).toBe(1);
    expect((await ctx.api.get('/api/transactions?from=2026-02-10&to=2026-02-10')).body.total).toBe(2);
  });

  it('filters by inclusive amount range', async () => {
    const res = await ctx.api.get('/api/transactions?minAmount=800&maxAmount=2500');
    expect(res.body.data.map((t: { amountCents: number }) => t.amountCents).sort((a: number, b: number) => a - b)).toEqual([800, 1500, 2500]);
  });

  it('searches description or notes case-insensitively, treating wildcards literally', async () => {
    expect((await ctx.api.get('/api/transactions?q=COFFEE')).body.total).toBe(1);
    expect((await ctx.api.get('/api/transactions?q=weekly shop')).body.total).toBe(1); // notes
    expect((await ctx.api.get('/api/transactions?q=%25')).body.total).toBe(1); // literal %
    expect((await ctx.api.get('/api/transactions?q=_milk')).body.total).toBe(1); // literal _
    expect((await ctx.api.get('/api/transactions?q=zzz')).body.total).toBe(0);
  });

  it('combines filters', async () => {
    const res = await ctx.api.get(`/api/transactions?type=expense&categoryId=${food.id}&from=2026-02-01&q=groc`);
    expect(res.body.total).toBe(1);
  });

  it('paginates and reports the full total', async () => {
    const p1 = await ctx.api.get('/api/transactions?pageSize=2&page=1');
    expect(p1.body).toMatchObject({ page: 1, pageSize: 2, total: 5 });
    expect(p1.body.data).toHaveLength(2);
    const p3 = await ctx.api.get('/api/transactions?pageSize=2&page=3');
    expect(p3.body.data).toHaveLength(1);
    const p4 = await ctx.api.get('/api/transactions?pageSize=2&page=4');
    expect(p4.body).toMatchObject({ data: [], page: 4, pageSize: 2, total: 5 });
    const ids = [
      ...(await ctx.api.get('/api/transactions?pageSize=2&page=1')).body.data,
      ...(await ctx.api.get('/api/transactions?pageSize=2&page=2')).body.data,
      ...p3.body.data,
    ].map((t: { id: number }) => t.id);
    expect(new Set(ids).size).toBe(5);
  });

  it.each([
    'type=bogus',
    'categoryId=abc',
    'categoryId=0',
    'from=2026-02-30',
    'to=nope',
    'from=2026-03-01&to=2026-02-01',
    'minAmount=-1',
    'minAmount=1.5',
    'maxAmount=abc',
    'minAmount=500&maxAmount=100',
    'sort=price',
    'page=0',
    'page=abc',
    'pageSize=0',
    'pageSize=101',
    'pageSize=-1',
    'type=expense&type=income',
  ])('rejects invalid query %s', async (qs) => {
    const res = await ctx.api.get(`/api/transactions?${qs}`);
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect((error.details ?? []).length).toBeGreaterThan(0);
  });

  it('accepts pageSize boundaries', async () => {
    expect((await ctx.api.get('/api/transactions?pageSize=1')).status).toBe(200);
    expect((await ctx.api.get('/api/transactions?pageSize=100')).status).toBe(200);
  });
});

describe('GET /api/transactions/export.csv', () => {
  it('exports the exact header, text/csv, 2-dp amounts and RFC 4180 quoting', async () => {
    const cat = await createCategory(ctx, 'Food, Drink', 'expense');
    await createTransaction(ctx, cat.id, {
      date: '2026-03-01',
      amountCents: 1250,
      description: 'Dinner, "fancy"',
      notes: 'line1\nline2',
    });
    await createTransaction(ctx, food.id, { date: '2026-02-01', amountCents: 5, description: 'Gum' });
    const res = await ctx.api.get('/api/transactions/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toContain('attachment');
    const lines = res.text.split('\r\n');
    expect(lines[0]).toBe('id,date,type,category,description,amount,notes');
    expect(res.text).toContain('2026-03-01,expense,"Food, Drink","Dinner, ""fancy""",12.50,"line1\nline2"');
    expect(res.text).toContain(',2026-02-01,expense,Food,Gum,0.05,');
    expect(res.text.endsWith('\r\n')).toBe(true);
  });

  it('returns just the header when nothing matches', async () => {
    const res = await ctx.api.get('/api/transactions/export.csv?q=nothing');
    expect(res.status).toBe(200);
    expect(res.text).toBe('id,date,type,category,description,amount,notes\r\n');
  });

  it('applies filters and sort but ignores pagination', async () => {
    for (let i = 1; i <= 25; i++) {
      await createTransaction(ctx, food.id, { date: `2026-03-${String(i).padStart(2, '0')}`, amountCents: i * 100, description: `Item ${i}` });
    }
    await createTransaction(ctx, salary.id, { type: 'income', amountCents: 999, description: 'Pay' });
    const res = await ctx.api.get('/api/transactions/export.csv?type=expense&sort=amount&page=2&pageSize=5');
    const lines = res.text.trimEnd().split('\r\n');
    expect(lines).toHaveLength(26);
    expect(lines[1]).toContain('Item 1,1.00');
    expect(lines[25]).toContain('Item 25,25.00');
  });

  it('validates the same query parameters', async () => {
    expectError(await ctx.api.get('/api/transactions/export.csv?from=bad'), 400, 'VALIDATION_ERROR');
    expectError(await ctx.api.get('/api/transactions/export.csv?sort=zzz'), 400, 'VALIDATION_ERROR');
  });
});
