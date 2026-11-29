import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, addTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
let expense: { id: number };
let income: { id: number };

beforeEach(async () => {
  ctx = makeContext();
  expense = await addCategory(ctx.app, { name: 'Groceries' });
  income = await addCategory(ctx.app, { name: 'Salary', type: 'income' });
});

const valid = () => ({
  type: 'expense',
  amountCents: 1250,
  categoryId: expense.id,
  date: '2026-03-10',
  description: 'Lunch',
});

describe('POST /api/transactions', () => {
  it('creates a transaction with notes defaulting to null', async () => {
    const res = await request(ctx.app).post('/api/transactions').send(valid());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, type: 'expense', amountCents: 1250, categoryId: expense.id, date: '2026-03-10', description: 'Lunch', notes: null });
    expect(typeof res.body.createdAt).toBe('string');
    expect(typeof res.body.updatedAt).toBe('string');
  });

  it('trims the description, stores notes and ignores unknown fields', async () => {
    const res = await request(ctx.app)
      .post('/api/transactions')
      .send({ ...valid(), description: '  Dinner  ', notes: 'with friends', id: 50, bogus: 1 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, description: 'Dinner', notes: 'with friends' });
    expect(res.body).not.toHaveProperty('bogus');
  });

  it('accepts explicit null notes and boundary amounts and notes length', async () => {
    expect((await request(ctx.app).post('/api/transactions').send({ ...valid(), notes: null })).body.notes).toBeNull();
    expect((await request(ctx.app).post('/api/transactions').send({ ...valid(), amountCents: 1 })).status).toBe(201);
    expect((await request(ctx.app).post('/api/transactions').send({ ...valid(), amountCents: 100000000 })).status).toBe(201);
    expect((await request(ctx.app).post('/api/transactions').send({ ...valid(), notes: 'n'.repeat(500), description: 'd'.repeat(120) })).status).toBe(201);
  });

  it.each([
    ['empty body', {}, ['type', 'amountCents', 'categoryId', 'date', 'description']],
    ['amount zero', { amountCents: 0 }, ['amountCents']],
    ['amount negative', { amountCents: -1 }, ['amountCents']],
    ['amount too large', { amountCents: 100000001 }, ['amountCents']],
    ['amount float', { amountCents: 12.5 }, ['amountCents']],
    ['amount string', { amountCents: '100' }, ['amountCents']],
    ['amount null', { amountCents: null }, ['amountCents']],
    ['bad type', { type: 'transfer' }, ['type']],
    ['invalid calendar date', { date: '2026-02-30' }, ['date']],
    ['non-leap Feb 29', { date: '2026-02-29' }, ['date']],
    ['wrong date format', { date: '10/03/2026' }, ['date']],
    ['datetime', { date: '2026-03-10T00:00:00Z' }, ['date']],
    ['blank description', { description: '   ' }, ['description']],
    ['long description', { description: 'd'.repeat(121) }, ['description']],
    ['long notes', { notes: 'n'.repeat(501) }, ['notes']],
    ['numeric notes', { notes: 5 }, ['notes']],
    ['string categoryId', { categoryId: '1' }, ['categoryId']],
    ['float categoryId', { categoryId: 1.5 }, ['categoryId']],
  ])('rejects %s', async (_l, override, fields) => {
    const body = _l === 'empty body' ? {} : { ...valid(), ...override };
    const res = await request(ctx.app).post('/api/transactions').send(body);
    expectError(res, 400, 'VALIDATION_ERROR');
    const got = res.body.error.details.map((d: { field: string }) => d.field);
    for (const f of fields) expect(got).toContain(f);
  });

  it('rejects a category of the wrong type (field categoryId)', async () => {
    const res = await request(ctx.app).post('/api/transactions').send({ ...valid(), categoryId: income.id });
    expectError(res, 400, 'VALIDATION_ERROR', 'categoryId');
  });

  it('rejects a non-existent category (field categoryId)', async () => {
    expectError(await request(ctx.app).post('/api/transactions').send({ ...valid(), categoryId: 9999 }), 400, 'VALIDATION_ERROR', 'categoryId');
  });

  it('does not persist rejected transactions', async () => {
    await request(ctx.app).post('/api/transactions').send({ ...valid(), amountCents: 1.5 });
    expect((await request(ctx.app).get('/api/transactions')).body.total).toBe(0);
  });
});

describe('GET /api/transactions/:id', () => {
  it('returns a transaction or 404', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    const res = await request(ctx.app).get(`/api/transactions/${t.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(t);
    for (const id of ['999', 'abc', '0', '-3', '1.5']) {
      expectError(await request(ctx.app).get(`/api/transactions/${id}`), 404, 'NOT_FOUND');
    }
  });
});

describe('PATCH /api/transactions/:id', () => {
  it('updates a subset of fields', async () => {
    const t = await addTransaction(ctx.app, expense.id, { notes: 'old' });
    const res = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ amountCents: 999, description: ' Updated ', notes: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: t.id, amountCents: 999, description: 'Updated', notes: null, date: '2026-03-10', type: 'expense' });
  });

  it('accepts an empty body as a no-op', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    const res = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({});
    expect(res.status).toBe(200);
    expect(res.body.description).toBe('Lunch');
  });

  it('requires a matching category when the type changes', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ type: 'income' }), 400, 'VALIDATION_ERROR', 'categoryId');
    const ok = await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ type: 'income', categoryId: income.id });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ type: 'income', categoryId: income.id });
  });

  it('rejects a category of the other type or a missing one', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ categoryId: income.id }), 400, 'VALIDATION_ERROR', 'categoryId');
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ categoryId: 4242 }), 400, 'VALIDATION_ERROR', 'categoryId');
  });

  it('validates fields and leaves the record untouched on failure', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ amountCents: '5' }), 400, 'VALIDATION_ERROR', 'amountCents');
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ date: '2026-02-30' }), 400, 'VALIDATION_ERROR', 'date');
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ description: '' }), 400, 'VALIDATION_ERROR', 'description');
    expectError(await request(ctx.app).patch(`/api/transactions/${t.id}`).send({ description: null }), 400, 'VALIDATION_ERROR', 'description');
    expect((await request(ctx.app).get(`/api/transactions/${t.id}`)).body).toEqual(t);
  });

  it('returns 404 for unknown and non-numeric ids', async () => {
    expectError(await request(ctx.app).patch('/api/transactions/55').send({ amountCents: 5 }), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).patch('/api/transactions/x').send({ amountCents: 5 }), 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/transactions/:id', () => {
  it('deletes with 204 and then 404s', async () => {
    const t = await addTransaction(ctx.app, expense.id);
    const res = await request(ctx.app).delete(`/api/transactions/${t.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await request(ctx.app).delete(`/api/transactions/${t.id}`), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).delete('/api/transactions/abc'), 404, 'NOT_FOUND');
  });
});

describe('GET /api/transactions (list)', () => {
  beforeEach(async () => {
    await addTransaction(ctx.app, expense.id, { date: '2026-03-01', amountCents: 500, description: 'Coffee beans' });
    await addTransaction(ctx.app, expense.id, { date: '2026-03-05', amountCents: 2000, description: 'Weekly shop', notes: 'Used 50%_off coupon' });
    await addTransaction(ctx.app, expense.id, { date: '2026-03-05', amountCents: 2000, description: 'Same day twin' });
    await addTransaction(ctx.app, income.id, { type: 'income', date: '2026-03-10', amountCents: 300000, description: 'March salary' });
    await addTransaction(ctx.app, expense.id, { date: '2026-04-02', amountCents: 750, description: 'April snack', notes: 'Tasty COFFEE' });
  });

  const ids = (res: request.Response) => res.body.data.map((t: { id: number }) => t.id);

  it('returns the envelope with defaults (sort -date, page 1, pageSize 20)', async () => {
    const res = await request(ctx.app).get('/api/transactions');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(ids(res)).toEqual([5, 4, 3, 2, 1]);
  });

  it('sorts by date, -date, amount and -amount with id-descending ties', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?sort=date'))).toEqual([1, 3, 2, 4, 5]);
    expect(ids(await request(ctx.app).get('/api/transactions?sort=-date'))).toEqual([5, 4, 3, 2, 1]);
    expect(ids(await request(ctx.app).get('/api/transactions?sort=amount'))).toEqual([1, 5, 3, 2, 4]);
    expect(ids(await request(ctx.app).get('/api/transactions?sort=-amount'))).toEqual([4, 3, 2, 5, 1]);
  });

  it('filters by type and categoryId', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?type=income'))).toEqual([4]);
    expect((await request(ctx.app).get('/api/transactions?type=expense')).body.total).toBe(4);
    expect((await request(ctx.app).get(`/api/transactions?categoryId=${income.id}`)).body.total).toBe(1);
    expect((await request(ctx.app).get('/api/transactions?categoryId=9999')).body.total).toBe(0);
  });

  it('filters by inclusive date bounds', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?from=2026-03-05&to=2026-03-10&sort=date'))).toEqual([3, 2, 4]);
    expect(ids(await request(ctx.app).get('/api/transactions?from=2026-04-01'))).toEqual([5]);
    expect(ids(await request(ctx.app).get('/api/transactions?to=2026-03-01'))).toEqual([1]);
    expect(ids(await request(ctx.app).get('/api/transactions?from=2026-03-05&to=2026-03-05'))).toEqual([3, 2]);
  });

  it('filters by inclusive amount bounds', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?minAmount=750&maxAmount=2000&sort=amount'))).toEqual([5, 3, 2]);
    expect(ids(await request(ctx.app).get('/api/transactions?minAmount=300000'))).toEqual([4]);
  });

  it('searches case-insensitively for non-ASCII letters too', async () => {
    await addTransaction(ctx.app, expense.id, { description: 'Éclair été', notes: 'Ünïcode NOTE' });
    expect((await request(ctx.app).get('/api/transactions?q=' + encodeURIComponent('éCLAIR'))).body.total).toBe(1);
    expect((await request(ctx.app).get('/api/transactions?q=' + encodeURIComponent('ünïcode'))).body.total).toBe(1);
  });

  it('searches description or notes case-insensitively', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?q=coffee&sort=date'))).toEqual([1, 5]);
    expect(ids(await request(ctx.app).get('/api/transactions?q=SALARY'))).toEqual([4]);
    expect(ids(await request(ctx.app).get('/api/transactions?q=nomatch'))).toEqual([]);
  });

  it('treats LIKE wildcards in q literally', async () => {
    expect(ids(await request(ctx.app).get('/api/transactions?q=' + encodeURIComponent('50%_off')))).toEqual([2]);
    expect(ids(await request(ctx.app).get('/api/transactions?q=' + encodeURIComponent('%')))).toEqual([2]);
    expect(ids(await request(ctx.app).get('/api/transactions?q=' + encodeURIComponent('_')))).toEqual([2]);
  });

  it('combines filters', async () => {
    const res = await request(ctx.app).get('/api/transactions?type=expense&q=coffee&from=2026-04-01');
    expect(ids(res)).toEqual([5]);
    expect(res.body.total).toBe(1);
  });

  it('paginates and reports total ignoring pagination', async () => {
    const p1 = await request(ctx.app).get('/api/transactions?pageSize=2&page=1');
    expect(p1.body).toMatchObject({ page: 1, pageSize: 2, total: 5 });
    expect(ids(p1)).toEqual([5, 4]);
    expect(ids(await request(ctx.app).get('/api/transactions?pageSize=2&page=2'))).toEqual([3, 2]);
    expect(ids(await request(ctx.app).get('/api/transactions?pageSize=2&page=3'))).toEqual([1]);
    const beyond = await request(ctx.app).get('/api/transactions?pageSize=2&page=4');
    expect(beyond.status).toBe(200);
    expect(beyond.body).toEqual({ data: [], page: 4, pageSize: 2, total: 5 });
    const huge = await request(ctx.app).get('/api/transactions?page=999999999999&pageSize=100');
    expect(huge.body.data).toEqual([]);
    expect(huge.body.total).toBe(5);
  });

  it('ignores empty-string filters and unknown query parameters', async () => {
    const res = await request(ctx.app).get('/api/transactions?type=&q=&from=&to=&foo=bar');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(5);
  });

  it.each([
    ['type=bogus', 'type'],
    ['categoryId=abc', 'categoryId'],
    ['categoryId=0', 'categoryId'],
    ['from=2026-02-30', 'from'],
    ['to=yesterday', 'to'],
    ['from=2026-04-01&to=2026-03-01', 'from'],
    ['minAmount=-1', 'minAmount'],
    ['maxAmount=1.5', 'maxAmount'],
    ['minAmount=10&maxAmount=5', 'minAmount'],
    ['sort=bogus', 'sort'],
    ['sort=-id', 'sort'],
    ['page=0', 'page'],
    ['page=-1', 'page'],
    ['page=x', 'page'],
    ['pageSize=0', 'pageSize'],
    ['pageSize=101', 'pageSize'],
    ['pageSize=abc', 'pageSize'],
  ])('rejects query %s', async (qs, field) => {
    expectError(await request(ctx.app).get(`/api/transactions?${qs}`), 400, 'VALIDATION_ERROR', field);
  });

  it('collects several invalid query parameters in details', async () => {
    const res = await request(ctx.app).get('/api/transactions?type=x&page=0&sort=nope');
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['page', 'sort', 'type']);
  });
});

describe('GET /api/transactions/export.csv', () => {
  it('is routed before /:id and returns exactly the header for an empty set', async () => {
    const res = await request(ctx.app).get('/api/transactions/export.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.text.trim()).toBe('id,date,type,category,description,amount,notes');
  });

  it('exports rows with 2-decimal amounts, category names and RFC 4180 quoting', async () => {
    const dining = await addCategory(ctx.app, { name: 'Dining, "Out"' });
    await addTransaction(ctx.app, expense.id, { description: 'Plain', amountCents: 1250, date: '2026-03-01' });
    await addTransaction(ctx.app, dining.id, {
      description: 'Pizza, "large"',
      amountCents: 5,
      date: '2026-03-02',
      notes: 'line one\nline two',
    });
    await addTransaction(ctx.app, income.id, { type: 'income', description: 'Pay', amountCents: 100000000, date: '2026-03-03' });
    const res = await request(ctx.app).get('/api/transactions/export.csv?sort=date');
    expect(res.status).toBe(200);
    expect(res.text).toBe(
      [
        'id,date,type,category,description,amount,notes',
        '1,2026-03-01,expense,Groceries,Plain,12.50,',
        '2,2026-03-02,expense,"Dining, ""Out""","Pizza, ""large""",0.05,"line one\nline two"',
        '3,2026-03-03,income,Salary,Pay,1000000.00,',
      ].join('\r\n'),
    );
    expect(res.headers['content-disposition']).toMatch(/attachment/);
  });

  it('uses CRLF line endings with no trailing newline', async () => {
    await addTransaction(ctx.app, expense.id);
    const res = await request(ctx.app).get('/api/transactions/export.csv');
    expect(res.text.split('\r\n')).toHaveLength(2);
    expect(res.text.endsWith('\n')).toBe(false);
  });

  it('applies the same filters and sort as the list and ignores pagination', async () => {
    for (let i = 1; i <= 25; i++) {
      await addTransaction(ctx.app, expense.id, { date: `2026-03-${String(i).padStart(2, '0')}`, description: `Item ${i}` });
    }
    await addTransaction(ctx.app, income.id, { type: 'income', date: '2026-03-02', description: 'Pay' });
    const all = await request(ctx.app).get('/api/transactions/export.csv?type=expense&pageSize=2&page=3');
    expect(all.text.split('\r\n')).toHaveLength(26);
    const filtered = await request(ctx.app).get('/api/transactions/export.csv?from=2026-03-24&sort=date');
    expect(filtered.text.split('\r\n').map((l) => l.split(',')[1])).toEqual(['date', '2026-03-24', '2026-03-25']);
    const desc = await request(ctx.app).get('/api/transactions/export.csv?from=2026-03-24');
    expect(desc.text.split('\r\n').map((l) => l.split(',')[1])).toEqual(['date', '2026-03-25', '2026-03-24']);
  });

  it('validates the filters', async () => {
    expectError(await request(ctx.app).get('/api/transactions/export.csv?from=2026-05-01&to=2026-01-01'), 400, 'VALIDATION_ERROR', 'from');
    expectError(await request(ctx.app).get('/api/transactions/export.csv?sort=zzz'), 400, 'VALIDATION_ERROR', 'sort');
  });
});
