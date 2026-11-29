import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestContext, expectValidationField, makeCategory, makeTransaction } from './helpers.js';

describe('categories API', () => {
  it('creates a category, trims the name and lower-cases the color', async () => {
    const { app } = createTestContext();
    const res = await request(app)
      .post('/api/categories')
      .send({ name: '  Groceries  ', type: 'expense', color: '#22C55E', extra: 'ignored' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, name: 'Groceries', type: 'expense', color: '#22c55e' });
    expect(res.body.extra).toBeUndefined();
    expect(new Date(res.body.createdAt).toISOString()).toBe(res.body.createdAt);
    expect(res.body.updatedAt).toBeTruthy();
  });

  it.each([
    ['missing everything', {}, ['name', 'type', 'color']],
    ['empty name', { name: '   ', type: 'expense', color: '#000000' }, ['name']],
    ['41 char name', { name: 'a'.repeat(41), type: 'expense', color: '#000000' }, ['name']],
    ['non-string name', { name: 5, type: 'expense', color: '#000000' }, ['name']],
    ['bad type', { name: 'A', type: 'other', color: '#000000' }, ['type']],
    ['short color', { name: 'A', type: 'expense', color: '#fff' }, ['color']],
    ['color without hash', { name: 'A', type: 'expense', color: '000000' }, ['color']],
    ['non-hex color', { name: 'A', type: 'expense', color: '#gggggg' }, ['color']],
  ])('rejects %s', async (_label, body, fields) => {
    const { app } = createTestContext();
    const res = await request(app).post('/api/categories').send(body);
    expect(res.status).toBe(400);
    for (const f of fields) expectValidationField(res.body, f);
  });

  it('accepts a 40 character name', async () => {
    const { app } = createTestContext();
    const res = await request(app)
      .post('/api/categories')
      .send({ name: 'a'.repeat(40), type: 'income', color: '#000000' });
    expect(res.status).toBe(201);
  });

  it('rejects duplicate names case-insensitively within a type but allows across types', async () => {
    const { app } = createTestContext();
    await makeCategory(app, { name: 'Bonus', type: 'income' });
    const dup = await request(app)
      .post('/api/categories')
      .send({ name: ' BONUS ', type: 'income', color: '#000000' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect(dup.body.error.message).toBe('An income category named "BONUS" already exists');
    const other = await request(app)
      .post('/api/categories')
      .send({ name: 'bonus', type: 'expense', color: '#000000' });
    expect(other.status).toBe(201);
  });

  it('lists sorted by name case-insensitively and filters by type', async () => {
    const { app } = createTestContext();
    await makeCategory(app, { name: 'zebra' });
    await makeCategory(app, { name: 'Apple' });
    await makeCategory(app, { name: 'banana' });
    await makeCategory(app, { name: 'Salary', type: 'income' });
    const all = await request(app).get('/api/categories');
    expect(all.status).toBe(200);
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'Salary', 'zebra']);
    const income = await request(app).get('/api/categories?type=income');
    expect(income.body.map((c: { name: string }) => c.name)).toEqual(['Salary']);
    const expense = await request(app).get('/api/categories?type=expense');
    expect(expense.body).toHaveLength(3);
  });

  it('rejects an invalid type filter', async () => {
    const { app } = createTestContext();
    const res = await request(app).get('/api/categories?type=bogus');
    expect(res.status).toBe(400);
    expectValidationField(res.body, 'type');
    const multi = await request(app).get('/api/categories?type=income&type=expense');
    expect(multi.status).toBe(400);
  });

  it('gets by id, 404 for missing and non-numeric ids', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    expect((await request(app).get(`/api/categories/${c.id}`)).body.name).toBe('Groceries');
    for (const id of ['999', 'abc', '0', '-1', '1.5', '1e3', '99999999999999999999']) {
      const res = await request(app).get(`/api/categories/${id}`);
      expect(res.status, id).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('patches name and color', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const res = await request(app)
      .patch(`/api/categories/${c.id}`)
      .send({ name: 'Food', color: '#ABCDEF', type: 'expense' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Food', color: '#abcdef', type: 'expense' });
    const empty = await request(app).patch(`/api/categories/${c.id}`).send({});
    expect(empty.status).toBe(200);
    expect(empty.body.name).toBe('Food');
  });

  it('allows renaming to a different case of its own name', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app, { name: 'food' });
    const res = await request(app).patch(`/api/categories/${c.id}`).send({ name: 'Food' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Food');
  });

  it('refuses to change type via PATCH', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const res = await request(app).patch(`/api/categories/${c.id}`).send({ type: 'income' });
    expect(res.status).toBe(400);
    expectValidationField(res.body, 'type');
    const after = await request(app).get(`/api/categories/${c.id}`);
    expect(after.body.type).toBe('expense');
  });

  it('validates PATCH fields, 404s and 409s on rename clash', async () => {
    const { app } = createTestContext();
    const a = await makeCategory(app, { name: 'A' });
    await makeCategory(app, { name: 'B' });
    expectValidationField(
      (await request(app).patch(`/api/categories/${a.id}`).send({ name: '' })).body,
      'name',
    );
    expectValidationField(
      (await request(app).patch(`/api/categories/${a.id}`).send({ color: 'red' })).body,
      'color',
    );
    expect((await request(app).patch('/api/categories/999').send({ name: 'X' })).status).toBe(404);
    expect((await request(app).patch('/api/categories/abc').send({ name: 'X' })).status).toBe(404);
    const clash = await request(app).patch(`/api/categories/${a.id}`).send({ name: 'b' });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('CONFLICT');
    expect(clash.body.error.message).toMatch(/^An (income|expense) category named "b" already exists$/);
  });

  it('deletes unused categories with 204 and 404s afterwards', async () => {
    const { app } = createTestContext();
    const c = await makeCategory(app);
    const del = await request(app).delete(`/api/categories/${c.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await request(app).delete(`/api/categories/${c.id}`)).status).toBe(404);
    expect((await request(app).delete('/api/categories/xyz')).status).toBe(404);
  });

  it('blocks deleting a category used by a transaction or a budget', async () => {
    const { app } = createTestContext();
    const used = await makeCategory(app, { name: 'Used' });
    await makeTransaction(app, used.id);
    const res = await request(app).delete(`/api/categories/${used.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATEGORY_IN_USE');
    expect(res.body.error.message).toMatch(/Used/);

    const budgeted = await makeCategory(app, { name: 'Budgeted' });
    const b = await request(app)
      .post('/api/budgets')
      .send({ categoryId: budgeted.id, month: '2026-03', limitCents: 5000 });
    expect((await request(app).delete(`/api/categories/${budgeted.id}`)).body.error.code).toBe(
      'CATEGORY_IN_USE',
    );
    await request(app).delete(`/api/budgets/${b.body.id}`);
    expect((await request(app).delete(`/api/categories/${budgeted.id}`)).status).toBe(204);
  });
});
