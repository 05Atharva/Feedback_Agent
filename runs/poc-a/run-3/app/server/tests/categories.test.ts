import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, addTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(() => {
  ctx = makeContext();
});

describe('POST /api/categories', () => {
  it('creates a category, trimming the name and lower-casing the color', async () => {
    const res = await request(ctx.app).post('/api/categories').send({ name: '  Food  ', type: 'expense', color: '#AABBCC' });
    expect(res.status).toBe(201);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject({ id: 1, name: 'Food', type: 'expense', color: '#aabbcc' });
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body.updatedAt).toBe(res.body.createdAt);
  });

  it('ignores unknown body fields', async () => {
    const res = await request(ctx.app)
      .post('/api/categories')
      .send({ name: 'X', type: 'income', color: '#000000', id: 99, createdAt: 'nope', extra: true });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe(1);
    expect(res.body).not.toHaveProperty('extra');
  });

  it.each([
    ['empty body', {}, ['name', 'type', 'color']],
    ['blank name', { name: '   ', type: 'expense', color: '#000000' }, ['name']],
    ['name too long', { name: 'a'.repeat(41), type: 'expense', color: '#000000' }, ['name']],
    ['numeric name', { name: 5, type: 'expense', color: '#000000' }, ['name']],
    ['null name', { name: null, type: 'expense', color: '#000000' }, ['name']],
    ['bad type', { name: 'A', type: 'other', color: '#000000' }, ['type']],
    ['short hex', { name: 'A', type: 'expense', color: '#fff' }, ['color']],
    ['no hash', { name: 'A', type: 'expense', color: '00ff00' }, ['color']],
    ['non-hex digits', { name: 'A', type: 'expense', color: '#gggggg' }, ['color']],
  ])('rejects %s', async (_label, body, fields) => {
    const res = await request(ctx.app).post('/api/categories').send(body);
    expectError(res, 400, 'VALIDATION_ERROR');
    for (const f of fields) expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(f);
  });

  it('rejects a JSON array body and malformed JSON', async () => {
    expectError(await request(ctx.app).post('/api/categories').send([1, 2]), 400, 'VALIDATION_ERROR', 'body');
    const bad = await request(ctx.app).post('/api/categories').set('Content-Type', 'application/json').send('{"name": ');
    expectError(bad, 400, 'VALIDATION_ERROR', 'body');
  });

  it('returns 409 for a case-insensitive duplicate in the same type only', async () => {
    await addCategory(ctx.app, { name: 'Food' });
    const dup = await request(ctx.app).post('/api/categories').send({ name: ' fOOD ', type: 'expense', color: '#000000' });
    expectError(dup, 409, 'CONFLICT');
    expect(dup.body.error.message).toBe('An expense category named "fOOD" already exists');
    const other = await request(ctx.app).post('/api/categories').send({ name: 'food', type: 'income', color: '#000000' });
    expect(other.status).toBe(201);
  });

  it('treats non-ASCII names case-insensitively', async () => {
    await addCategory(ctx.app, { name: 'Éclair' });
    const dup = await request(ctx.app).post('/api/categories').send({ name: 'éCLAIR', type: 'expense', color: '#000000' });
    expectError(dup, 409, 'CONFLICT');
  });
});

describe('GET /api/categories', () => {
  it('returns an empty array on a fresh database', async () => {
    const res = await request(ctx.app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('sorts by name case-insensitively and breaks ties by id', async () => {
    await addCategory(ctx.app, { name: 'banana' });
    await addCategory(ctx.app, { name: 'Cherry' });
    await addCategory(ctx.app, { name: 'apple' });
    await addCategory(ctx.app, { name: 'Apple', type: 'income' });
    const res = await request(ctx.app).get('/api/categories');
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(['apple', 'Apple', 'banana', 'Cherry']);
    expect(res.body.map((c: { id: number }) => c.id)).toEqual([3, 4, 1, 2]);
  });

  it('filters by type and rejects an invalid type', async () => {
    await addCategory(ctx.app, { name: 'Rent' });
    await addCategory(ctx.app, { name: 'Salary', type: 'income' });
    const expense = await request(ctx.app).get('/api/categories?type=expense');
    expect(expense.body.map((c: { name: string }) => c.name)).toEqual(['Rent']);
    const income = await request(ctx.app).get('/api/categories?type=income');
    expect(income.body.map((c: { name: string }) => c.name)).toEqual(['Salary']);
    expectError(await request(ctx.app).get('/api/categories?type=bogus'), 400, 'VALIDATION_ERROR', 'type');
    expectError(await request(ctx.app).get('/api/categories?type=a&type=b'), 400, 'VALIDATION_ERROR', 'type');
  });
});

describe('GET /api/categories/:id', () => {
  it('returns a category', async () => {
    const c = await addCategory(ctx.app);
    const res = await request(ctx.app).get(`/api/categories/${c.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ id: c.id, name: 'Groceries' }));
  });

  it.each(['999', 'abc', '0', '-1', '1.5', '1e2'])('returns 404 NOT_FOUND for id %s', async (id) => {
    expectError(await request(ctx.app).get(`/api/categories/${id}`), 404, 'NOT_FOUND');
  });
});

describe('PATCH /api/categories/:id', () => {
  it('updates name and color', async () => {
    const c = await addCategory(ctx.app);
    const res = await request(ctx.app).patch(`/api/categories/${c.id}`).send({ name: ' Food ', color: '#ABCDEF' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, name: 'Food', color: '#abcdef', type: 'expense' });
    expect((await request(ctx.app).get(`/api/categories/${c.id}`)).body.name).toBe('Food');
  });

  it('allows a partial update and an empty body (no-op)', async () => {
    const c = await addCategory(ctx.app);
    const only = await request(ctx.app).patch(`/api/categories/${c.id}`).send({ color: '#000000' });
    expect(only.body).toMatchObject({ name: 'Groceries', color: '#000000' });
    const empty = await request(ctx.app).patch(`/api/categories/${c.id}`).send({});
    expect(empty.status).toBe(200);
    expect(empty.body.name).toBe('Groceries');
  });

  it('allows type equal to the current one but rejects a different type', async () => {
    const c = await addCategory(ctx.app);
    expect((await request(ctx.app).patch(`/api/categories/${c.id}`).send({ type: 'expense', name: 'Same' })).status).toBe(200);
    expectError(await request(ctx.app).patch(`/api/categories/${c.id}`).send({ type: 'income' }), 400, 'VALIDATION_ERROR', 'type');
    expect((await request(ctx.app).get(`/api/categories/${c.id}`)).body.type).toBe('expense');
  });

  it('validates fields', async () => {
    const c = await addCategory(ctx.app);
    expectError(await request(ctx.app).patch(`/api/categories/${c.id}`).send({ name: '  ' }), 400, 'VALIDATION_ERROR', 'name');
    expectError(await request(ctx.app).patch(`/api/categories/${c.id}`).send({ color: 'blue' }), 400, 'VALIDATION_ERROR', 'color');
    expectError(await request(ctx.app).patch(`/api/categories/${c.id}`).send({ name: null }), 400, 'VALIDATION_ERROR', 'name');
  });

  it('returns 409 when renaming onto an existing name of the same type, but not onto itself', async () => {
    await addCategory(ctx.app, { name: 'Food' });
    const b = await addCategory(ctx.app, { name: 'Fun' });
    expectError(await request(ctx.app).patch(`/api/categories/${b.id}`).send({ name: 'FOOD' }), 409, 'CONFLICT');
    expect((await request(ctx.app).patch(`/api/categories/${b.id}`).send({ name: 'FUN' })).status).toBe(200);
  });

  it('returns 404 for unknown or non-numeric ids', async () => {
    expectError(await request(ctx.app).patch('/api/categories/77').send({ name: 'x' }), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).patch('/api/categories/abc').send({ name: 'x' }), 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/categories/:id', () => {
  it('deletes an unused category with 204 and no body', async () => {
    const c = await addCategory(ctx.app);
    const res = await request(ctx.app).delete(`/api/categories/${c.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await request(ctx.app).get(`/api/categories/${c.id}`), 404, 'NOT_FOUND');
  });

  it('returns 404 for unknown and non-numeric ids', async () => {
    expectError(await request(ctx.app).delete('/api/categories/12'), 404, 'NOT_FOUND');
    expectError(await request(ctx.app).delete('/api/categories/x'), 404, 'NOT_FOUND');
  });

  it('returns 409 CATEGORY_IN_USE when a transaction references it', async () => {
    const c = await addCategory(ctx.app);
    const t = await addTransaction(ctx.app, c.id);
    const res = await request(ctx.app).delete(`/api/categories/${c.id}`);
    expectError(res, 409, 'CATEGORY_IN_USE');
    expect(res.body.error.message).toMatch(/transaction/);
    await request(ctx.app).delete(`/api/transactions/${t.id}`);
    expect((await request(ctx.app).delete(`/api/categories/${c.id}`)).status).toBe(204);
  });

  it('returns 409 CATEGORY_IN_USE when a budget references it', async () => {
    const c = await addCategory(ctx.app);
    const b = await request(ctx.app).post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 1000 });
    expect(b.status).toBe(201);
    const res = await request(ctx.app).delete(`/api/categories/${c.id}`);
    expectError(res, 409, 'CATEGORY_IN_USE');
    expect(res.body.error.message).toMatch(/budget/);
  });
});
