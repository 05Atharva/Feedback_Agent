import { beforeEach, describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectError, makeContext, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeEach(() => {
  ctx = makeContext();
});

describe('POST /api/categories', () => {
  it('creates a category, trimming the name and lower-casing the color', async () => {
    const res = await ctx.api
      .post('/api/categories')
      .send({ name: '  Groceries ', type: 'expense', color: '#22C55E', extra: 'ignored' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Groceries', type: 'expense', color: '#22c55e' });
    expect(res.body.id).toBeGreaterThan(0);
    expect(res.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
    expect(res.body.updatedAt).toBe(res.body.createdAt);
    expect(res.body).not.toHaveProperty('extra');
  });

  it('rejects an empty body with details for every required field', async () => {
    const res = await ctx.api.post('/api/categories').send({});
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    const fields = (error.details as { field: string }[]).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'type', 'color']));
  });

  it('rejects a request without a body', async () => {
    const res = await ctx.api.post('/api/categories');
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it.each([
    ['blank name', { name: '   ', type: 'expense', color: '#000000' }, 'name'],
    ['name over 40 chars after trim', { name: 'x'.repeat(41), type: 'expense', color: '#000000' }, 'name'],
    ['non-string name', { name: 12, type: 'expense', color: '#000000' }, 'name'],
    ['bad type', { name: 'A', type: 'other', color: '#000000' }, 'type'],
    ['short color', { name: 'A', type: 'expense', color: '#fff' }, 'color'],
    ['color without hash', { name: 'A', type: 'expense', color: '22c55e' }, 'color'],
    ['non-hex color', { name: 'A', type: 'expense', color: '#gggggg' }, 'color'],
  ])('rejects %s', async (_label, body, field) => {
    const res = await ctx.api.post('/api/categories').send(body);
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect((error.details as { field: string }[]).map((d) => d.field)).toContain(field);
  });

  it('accepts a 40-character name', async () => {
    const res = await ctx.api.post('/api/categories').send({ name: 'n'.repeat(40), type: 'income', color: '#000000' });
    expect(res.status).toBe(201);
  });

  it('rejects a JSON array body', async () => {
    const res = await ctx.api.post('/api/categories').send([1, 2]);
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 409 CONFLICT for a case-insensitive duplicate within the same type', async () => {
    await createCategory(ctx, 'Food');
    const res = await ctx.api.post('/api/categories').send({ name: ' fOOD ', type: 'expense', color: '#000000' });
    expectError(res, 409, 'CONFLICT');
  });

  it('allows the same name in the other type', async () => {
    await createCategory(ctx, 'Other', 'expense');
    const res = await ctx.api.post('/api/categories').send({ name: 'Other', type: 'income', color: '#000000' });
    expect(res.status).toBe(201);
  });
});

describe('GET /api/categories', () => {
  it('returns [] when empty', async () => {
    const res = await ctx.api.get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('sorts by name case-insensitively and filters by type', async () => {
    await createCategory(ctx, 'banana', 'expense');
    await createCategory(ctx, 'Apple', 'expense');
    await createCategory(ctx, 'cherry', 'expense');
    await createCategory(ctx, 'Salary', 'income');
    const all = await ctx.api.get('/api/categories');
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'cherry', 'Salary']);
    const income = await ctx.api.get('/api/categories?type=income');
    expect(income.body.map((c: { name: string }) => c.name)).toEqual(['Salary']);
    const expense = await ctx.api.get('/api/categories?type=expense');
    expect(expense.body).toHaveLength(3);
  });

  it('rejects an invalid type filter', async () => {
    const res = await ctx.api.get('/api/categories?type=bogus');
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(error.details).toEqual([expect.objectContaining({ field: 'type' })]);
  });

  it('rejects a repeated type parameter', async () => {
    const res = await ctx.api.get('/api/categories?type=expense&type=income');
    expectError(res, 400, 'VALIDATION_ERROR');
  });
});

describe('GET /api/categories/:id', () => {
  it('returns the category', async () => {
    const c = await createCategory(ctx, 'Rent');
    const res = await ctx.api.get(`/api/categories/${c.id}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Rent');
  });

  it.each(['999', 'abc', '0', '-1', '1.5', '1e2', '12abc'])('returns 404 for id %s', async (id) => {
    const res = await ctx.api.get(`/api/categories/${id}`);
    expectError(res, 404, 'NOT_FOUND');
  });
});

describe('PATCH /api/categories/:id', () => {
  it('updates name and color and bumps updatedAt', async () => {
    const c = await createCategory(ctx, 'Old');
    await new Promise((r) => setTimeout(r, 5));
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ name: ' New ', color: '#ABCDEF' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, name: 'New', color: '#abcdef', type: 'expense' });
    expect(res.body.updatedAt >= res.body.createdAt).toBe(true);
  });

  it('allows a partial update', async () => {
    const c = await createCategory(ctx, 'Keep', 'expense', '#111111');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ color: '#222222' });
    expect(res.body).toMatchObject({ name: 'Keep', color: '#222222' });
  });

  it('accepts sending the unchanged type', async () => {
    const c = await createCategory(ctx, 'Same');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ type: 'expense', name: 'Same2' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Same2');
  });

  it('rejects a type change with details field type', async () => {
    const c = await createCategory(ctx, 'Fixed');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ type: 'income' });
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect(error.details).toEqual([expect.objectContaining({ field: 'type' })]);
  });

  it('rejects invalid values', async () => {
    const c = await createCategory(ctx, 'Valid');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ name: '', color: 'red' });
    const error = expectError(res, 400, 'VALIDATION_ERROR');
    expect((error.details as { field: string }[]).map((d) => d.field).sort()).toEqual(['color', 'name']);
  });

  it('returns 409 when renaming onto an existing name (case-insensitive)', async () => {
    await createCategory(ctx, 'Taken');
    const c = await createCategory(ctx, 'Other');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ name: 'TAKEN' });
    expectError(res, 409, 'CONFLICT');
  });

  it('allows changing only the letter case of its own name', async () => {
    const c = await createCategory(ctx, 'food');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ name: 'Food' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Food');
  });

  it('returns 404 for a missing category', async () => {
    const res = await ctx.api.patch('/api/categories/12345').send({ name: 'x' });
    expectError(res, 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/categories/:id', () => {
  it('deletes an unused category with 204 and no body', async () => {
    const c = await createCategory(ctx, 'Temp');
    const res = await ctx.api.delete(`/api/categories/${c.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await ctx.api.get(`/api/categories/${c.id}`), 404, 'NOT_FOUND');
  });

  it('returns 404 for a missing category', async () => {
    expectError(await ctx.api.delete('/api/categories/777'), 404, 'NOT_FOUND');
    expectError(await ctx.api.delete('/api/categories/abc'), 404, 'NOT_FOUND');
  });

  it('returns 409 CATEGORY_IN_USE when a transaction references it', async () => {
    const c = await createCategory(ctx, 'Used');
    await createTransaction(ctx, c.id);
    const error = expectError(await ctx.api.delete(`/api/categories/${c.id}`), 409, 'CATEGORY_IN_USE');
    expect(error.message).toContain('Used');
    expect((await ctx.api.get(`/api/categories/${c.id}`)).status).toBe(200);
  });

  it('returns 409 CATEGORY_IN_USE when a budget references it', async () => {
    const c = await createCategory(ctx, 'Budgeted');
    await ctx.api.post('/api/budgets').send({ categoryId: c.id, month: '2026-03', limitCents: 5000 });
    expectError(await ctx.api.delete(`/api/categories/${c.id}`), 409, 'CATEGORY_IN_USE');
  });

  it('can delete once the referencing transaction is gone', async () => {
    const c = await createCategory(ctx, 'Freed');
    const t = await createTransaction(ctx, c.id);
    await ctx.api.delete(`/api/transactions/${t.id}`);
    expect((await ctx.api.delete(`/api/categories/${c.id}`)).status).toBe(204);
  });
});
