import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createCategory, createTransaction, expectValidation, makeApp } from './helpers.ts';

describe('categories', () => {
  it('creates a category, trims the name and lower-cases the color', async () => {
    const res = await request(makeApp())
      .post('/api/categories')
      .send({ name: '  Groceries  ', type: 'expense', color: '#22C55E' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Groceries', type: 'expense', color: '#22c55e' });
    expect(res.body.id).toBeGreaterThan(0);
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body.updatedAt).toBeTruthy();
  });

  it('validates the create body', async () => {
    const app = makeApp();
    const bad: Array<[Record<string, unknown>, string]> = [
      [{}, 'name'],
      [{ name: '', type: 'expense', color: '#000000' }, 'name'],
      [{ name: '   ', type: 'expense', color: '#000000' }, 'name'],
      [{ name: 'x'.repeat(41), type: 'expense', color: '#000000' }, 'name'],
      [{ name: 5, type: 'expense', color: '#000000' }, 'name'],
      [{ name: 'A', type: 'other', color: '#000000' }, 'type'],
      [{ name: 'A', color: '#000000' }, 'type'],
      [{ name: 'A', type: 'expense', color: 'red' }, 'color'],
      [{ name: 'A', type: 'expense', color: '#fff' }, 'color'],
      [{ name: 'A', type: 'expense', color: '#gggggg' }, 'color'],
      [{ name: 'A', type: 'expense' }, 'color'],
    ];
    for (const [body, field] of bad) {
      const res = await request(app).post('/api/categories').send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expectValidation(res.body, field);
    }
    expect((await request(app).post('/api/categories').send({ name: 'x'.repeat(40), type: 'income', color: '#000000' })).status).toBe(201);
  });

  it('reports every invalid field', async () => {
    const res = await request(makeApp()).post('/api/categories').send({});
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['color', 'name', 'type']);
  });

  it('enforces case-insensitive name uniqueness per type only', async () => {
    const app = makeApp();
    await createCategory(app, 'Food', 'expense');
    const dup = await request(app).post('/api/categories').send({ name: ' fOOD ', type: 'expense', color: '#111111' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const other = await request(app).post('/api/categories').send({ name: 'Food', type: 'income', color: '#111111' });
    expect(other.status).toBe(201);
  });

  it('lists sorted by name case-insensitively and filters by type', async () => {
    const app = makeApp();
    await createCategory(app, 'banana', 'expense');
    await createCategory(app, 'Apple', 'expense');
    await createCategory(app, 'cherry', 'expense');
    await createCategory(app, 'Zed', 'income');
    const all = await request(app).get('/api/categories');
    expect(all.status).toBe(200);
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'cherry', 'Zed']);
    const income = await request(app).get('/api/categories?type=income');
    expect(income.body.map((c: { name: string }) => c.name)).toEqual(['Zed']);
    const bad = await request(app).get('/api/categories?type=bogus');
    expect(bad.status).toBe(400);
    expectValidation(bad.body, 'type');
  });

  it('gets one category and 404s for missing or non-numeric ids', async () => {
    const app = makeApp();
    const id = await createCategory(app, 'Rent', 'expense');
    expect((await request(app).get(`/api/categories/${id}`)).body.name).toBe('Rent');
    for (const bad of ['999', 'abc', '0', '-1', '1.5', '1e3']) {
      const res = await request(app).get(`/api/categories/${bad}`);
      expect(res.status, bad).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect((await request(app).patch('/api/categories/abc').send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete('/api/categories/abc')).status).toBe(404);
    expect((await request(app).patch('/api/categories/999').send({ name: 'x' })).status).toBe(404);
    expect((await request(app).delete('/api/categories/999')).status).toBe(404);
  });

  it('patches name and color', async () => {
    const app = makeApp();
    const id = await createCategory(app, 'Rent', 'expense');
    const res = await request(app).patch(`/api/categories/${id}`).send({ name: ' Housing ', color: '#ABCDEF' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, name: 'Housing', color: '#abcdef', type: 'expense' });
    const same = await request(app).patch(`/api/categories/${id}`).send({ name: 'housing', type: 'expense' });
    expect(same.status).toBe(200);
    expect(same.body.name).toBe('housing');
  });

  it('rejects a type change but allows the same type', async () => {
    const app = makeApp();
    const id = await createCategory(app, 'Rent', 'expense');
    const res = await request(app).patch(`/api/categories/${id}`).send({ type: 'income' });
    expect(res.status).toBe(400);
    expectValidation(res.body, 'type');
    expect((await request(app).get(`/api/categories/${id}`)).body.type).toBe('expense');
  });

  it('validates patch fields and uniqueness', async () => {
    const app = makeApp();
    await createCategory(app, 'Food', 'expense');
    const id = await createCategory(app, 'Rent', 'expense');
    const bad = await request(app).patch(`/api/categories/${id}`).send({ name: '', color: 'nope' });
    expect(bad.status).toBe(400);
    expectValidation(bad.body, 'name');
    expectValidation(bad.body, 'color');
    const dup = await request(app).patch(`/api/categories/${id}`).send({ name: 'FOOD' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  it('deletes unused categories with 204 and no body', async () => {
    const app = makeApp();
    const id = await createCategory(app, 'Temp', 'expense');
    const res = await request(app).delete(`/api/categories/${id}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect((await request(app).get(`/api/categories/${id}`)).status).toBe(404);
  });

  it('refuses to delete categories used by transactions or budgets', async () => {
    const app = makeApp();
    const withTx = await createCategory(app, 'Food', 'expense');
    const withBudget = await createCategory(app, 'Fun', 'expense');
    await createTransaction(app, {
      type: 'expense', amountCents: 100, categoryId: withTx, date: '2026-03-01', description: 'x',
    });
    await request(app).post('/api/budgets').send({ categoryId: withBudget, month: '2026-03', limitCents: 1000 });
    for (const id of [withTx, withBudget]) {
      const res = await request(app).delete(`/api/categories/${id}`);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CATEGORY_IN_USE');
      expect(res.body.error.message).toMatch(/cannot be deleted/);
    }
  });
});
