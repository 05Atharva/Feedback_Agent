import { describe, expect, it } from 'vitest';
import { makeCategory, makeTx, setup } from './helpers.js';

describe('categories', () => {
  it('creates a category, trimming the name and lower-casing the color', async () => {
    const { api } = setup();
    const res = await api.post('/api/categories').send({ name: '  Groceries ', type: 'expense', color: '#22C55E' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, name: 'Groceries', type: 'expense', color: '#22c55e' });
    expect(res.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
    expect(res.body.updatedAt).toBe(res.body.createdAt);
  });

  it('reports every invalid field at once', async () => {
    const { api } = setup();
    const res = await api.post('/api/categories').send({ name: '   ', type: 'other', color: 'green' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(['color', 'name', 'type']);
  });

  it('reports missing fields and over-long names', async () => {
    const { api } = setup();
    const missing = await api.post('/api/categories').send({});
    expect(missing.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['color', 'name', 'type']);
    const long = await api.post('/api/categories').send({ name: 'x'.repeat(41), type: 'expense', color: '#000000' });
    expect(long.status).toBe(400);
    const ok = await api.post('/api/categories').send({ name: 'x'.repeat(40), type: 'expense', color: '#000000' });
    expect(ok.status).toBe(201);
    const notString = await api.post('/api/categories').send({ name: 5, type: 'expense', color: '#000000' });
    expect(notString.body.error.details[0].field).toBe('name');
  });

  it('rejects duplicate names case-insensitively within a type only', async () => {
    const { api } = setup();
    await makeCategory({ api } as never, 'Food', 'expense');
    const dup = await api.post('/api/categories').send({ name: 'fOOd ', type: 'expense', color: '#000000' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect(dup.body.error.message).toBe('An expense category named "fOOd" already exists.');
    const otherType = await api.post('/api/categories').send({ name: 'Food', type: 'income', color: '#000000' });
    expect(otherType.status).toBe(201);
  });

  it('lists sorted by name case-insensitively and filters by type', async () => {
    const ctx = setup();
    await makeCategory(ctx, 'banana', 'expense');
    await makeCategory(ctx, 'Apple', 'expense');
    await makeCategory(ctx, 'cherry', 'expense');
    await makeCategory(ctx, 'Salary', 'income');
    const all = await ctx.api.get('/api/categories');
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'cherry', 'Salary']);
    const income = await ctx.api.get('/api/categories?type=income');
    expect(income.body.map((c: { name: string }) => c.name)).toEqual(['Salary']);
    const bad = await ctx.api.get('/api/categories?type=nope');
    expect(bad.status).toBe(400);
    expect(bad.body.error.details[0].field).toBe('type');
  });

  it('gets one category and returns 404 for unknown or non-numeric ids', async () => {
    const ctx = setup();
    const c = await makeCategory(ctx, 'Food');
    expect((await ctx.api.get(`/api/categories/${c.id}`)).body.name).toBe('Food');
    for (const id of ['999', 'abc', '0', '-1', '1.5', '1e2']) {
      const res = await ctx.api.get(`/api/categories/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect((await ctx.api.patch('/api/categories/abc').send({ name: 'X' })).status).toBe(404);
    expect((await ctx.api.delete('/api/categories/999')).status).toBe(404);
  });

  it('patches name and color and refreshes updatedAt', async () => {
    const ctx = setup();
    const c = await makeCategory(ctx, 'Food');
    await new Promise((r) => setTimeout(r, 5));
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ name: 'Meals', color: '#ABCDEF' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Meals', color: '#abcdef', type: 'expense' });
    expect(res.body.updatedAt > res.body.createdAt).toBe(true);
  });

  it('keeps the type immutable', async () => {
    const ctx = setup();
    const c = await makeCategory(ctx, 'Food');
    const res = await ctx.api.patch(`/api/categories/${c.id}`).send({ type: 'income' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'type' })]);
    const same = await ctx.api.patch(`/api/categories/${c.id}`).send({ type: 'expense', name: 'Food2' });
    expect(same.status).toBe(200);
    expect(same.body.name).toBe('Food2');
  });

  it('validates PATCH fields and uniqueness', async () => {
    const ctx = setup();
    const a = await makeCategory(ctx, 'Alpha');
    await makeCategory(ctx, 'Beta');
    const bad = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: '', color: 'red' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['color', 'name']);
    const dup = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: 'BETA' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const self = await ctx.api.patch(`/api/categories/${a.id}`).send({ name: 'ALPHA' });
    expect(self.status).toBe(200);
    expect(self.body.name).toBe('ALPHA');
  });

  it('deletes an unused category with 204 and no body', async () => {
    const ctx = setup();
    const c = await makeCategory(ctx, 'Food');
    const res = await ctx.api.delete(`/api/categories/${c.id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect((await ctx.api.get(`/api/categories/${c.id}`)).status).toBe(404);
  });

  it('refuses to delete a category used by transactions or budgets', async () => {
    const ctx = setup();
    const used = await makeCategory(ctx, 'Food');
    await makeTx(ctx, used.id);
    await makeTx(ctx, used.id);
    const res = await ctx.api.delete(`/api/categories/${used.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATEGORY_IN_USE');
    expect(res.body.error.message).toBe("This category is used by 2 transactions and can't be deleted.");

    const budgeted = await makeCategory(ctx, 'Fun');
    await ctx.api.post('/api/budgets').send({ categoryId: budgeted.id, month: '2026-03', limitCents: 5000 });
    const res2 = await ctx.api.delete(`/api/categories/${budgeted.id}`);
    expect(res2.status).toBe(409);
    expect(res2.body.error.code).toBe('CATEGORY_IN_USE');
    expect(res2.body.error.message).toBe("This category is used by 1 budget and can't be deleted.");

    const both = await makeCategory(ctx, 'Both');
    await makeTx(ctx, both.id);
    await ctx.api.post('/api/budgets').send({ categoryId: both.id, month: '2026-03', limitCents: 5000 });
    const res3 = await ctx.api.delete(`/api/categories/${both.id}`);
    expect(res3.body.error.message).toBe("This category is used by 1 transaction and 1 budget and can't be deleted.");
  });
});
