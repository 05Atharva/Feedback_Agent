import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectValidation, makeApp, mkCategory, mkTx } from './helpers';

describe('categories API', () => {
  it('creates a category, trimming the name and lower-casing the color', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .post('/api/categories')
      .send({ name: '  Groceries  ', type: 'expense', color: '#22C55E' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Groceries', type: 'expense', color: '#22c55e' });
    expect(typeof res.body.id).toBe('number');
    expect(res.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(res.body.updatedAt).toBe(res.body.createdAt);
  });

  it.each([
    [{ name: '', type: 'expense', color: '#000000' }, 'name'],
    [{ name: '   ', type: 'expense', color: '#000000' }, 'name'],
    [{ name: 'x'.repeat(41), type: 'expense', color: '#000000' }, 'name'],
    [{ name: 5, type: 'expense', color: '#000000' }, 'name'],
    [{ name: 'A', type: 'other', color: '#000000' }, 'type'],
    [{ name: 'A', color: '#000000' }, 'type'],
    [{ name: 'A', type: 'expense', color: 'red' }, 'color'],
    [{ name: 'A', type: 'expense', color: '#fff' }, 'color'],
    [{ name: 'A', type: 'expense' }, 'color'],
  ])('rejects invalid body %j', async (body, field) => {
    const { app } = makeApp();
    const res = await request(app).post('/api/categories').send(body);
    expect(res.status).toBe(400);
    expectValidation(res.body, field);
  });

  it('accepts a 40 character name and rejects non-object bodies', async () => {
    const { app } = makeApp();
    const ok = await request(app)
      .post('/api/categories')
      .send({ name: 'x'.repeat(40), type: 'income', color: '#abcdef' });
    expect(ok.status).toBe(201);
    const arr = await request(app).post('/api/categories').send([1, 2]);
    expect(arr.status).toBe(400);
    expectValidation(arr.body, 'body');
    const none = await request(app).post('/api/categories');
    expect(none.status).toBe(400);
    expectValidation(none.body);
  });

  it('enforces case-insensitive uniqueness within a type only', async () => {
    const { app } = makeApp();
    await mkCategory(app, { name: 'Food', type: 'expense' });
    const dup = await request(app)
      .post('/api/categories')
      .send({ name: ' fOOD ', type: 'expense', color: '#000000' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    const other = await request(app)
      .post('/api/categories')
      .send({ name: 'food', type: 'income', color: '#000000' });
    expect(other.status).toBe(201);
  });

  it('lists categories sorted by name case-insensitively and filters by type', async () => {
    const { app } = makeApp();
    await mkCategory(app, { name: 'banana' });
    await mkCategory(app, { name: 'Apple' });
    await mkCategory(app, { name: 'cherry' });
    await mkCategory(app, { name: 'Salary', type: 'income' });
    const all = await request(app).get('/api/categories');
    expect(all.status).toBe(200);
    expect(all.body.map((c: { name: string }) => c.name)).toEqual(['Apple', 'banana', 'cherry', 'Salary']);
    const inc = await request(app).get('/api/categories?type=income');
    expect(inc.body.map((c: { name: string }) => c.name)).toEqual(['Salary']);
    const bad = await request(app).get('/api/categories?type=bogus');
    expect(bad.status).toBe(400);
    expectValidation(bad.body, 'type');
  });

  it('gets a category by id and 404s for missing or non-numeric ids', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const ok = await request(app).get(`/api/categories/${c.id}`);
    expect(ok.status).toBe(200);
    expect(ok.body.id).toBe(c.id);
    for (const id of ['999', 'abc', '0', '-1', '1.5', '99999999999999999999']) {
      const res = await request(app).get(`/api/categories/${id}`);
      expect(res.status, id).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('patches name and color, bumping updatedAt', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    await new Promise((r) => setTimeout(r, 5));
    const res = await request(app)
      .patch(`/api/categories/${c.id}`)
      .send({ name: 'Food', color: '#ABCDEF' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, name: 'Food', color: '#abcdef', type: 'expense' });
    expect(res.body.updatedAt > res.body.createdAt).toBe(true);
  });

  it('allows renaming to the same name with different case', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app, { name: 'food' });
    const res = await request(app).patch(`/api/categories/${c.id}`).send({ name: 'Food' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Food');
  });

  it('rejects type change but accepts the same type', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const bad = await request(app).patch(`/api/categories/${c.id}`).send({ type: 'income' });
    expect(bad.status).toBe(400);
    expectValidation(bad.body, 'type');
    const same = await request(app).patch(`/api/categories/${c.id}`).send({ type: 'expense', name: 'Eats' });
    expect(same.status).toBe(200);
    expect(same.body.name).toBe('Eats');
  });

  it('patch validation, conflict and 404', async () => {
    const { app } = makeApp();
    const a = await mkCategory(app, { name: 'A' });
    await mkCategory(app, { name: 'B' });
    const conflict = await request(app).patch(`/api/categories/${a.id}`).send({ name: 'b' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('CONFLICT');
    const badColor = await request(app).patch(`/api/categories/${a.id}`).send({ color: 'nope' });
    expect(badColor.status).toBe(400);
    expectValidation(badColor.body, 'color');
    const badName = await request(app).patch(`/api/categories/${a.id}`).send({ name: '' });
    expect(badName.status).toBe(400);
    const missing = await request(app).patch('/api/categories/999').send({ name: 'Z' });
    expect(missing.status).toBe(404);
    const empty = await request(app).patch(`/api/categories/${a.id}`).send({});
    expect(empty.status).toBe(200);
    expect(empty.body.name).toBe('A');
  });

  it('deletes unused categories with 204 and 404s afterwards', async () => {
    const { app } = makeApp();
    const c = await mkCategory(app);
    const del = await request(app).delete(`/api/categories/${c.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    expect((await request(app).delete(`/api/categories/${c.id}`)).status).toBe(404);
    expect((await request(app).delete('/api/categories/abc')).status).toBe(404);
  });

  it('refuses to delete categories used by transactions or budgets', async () => {
    const { app } = makeApp();
    const used = await mkCategory(app, { name: 'Used' });
    await mkTx(app, used.id);
    const res = await request(app).delete(`/api/categories/${used.id}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATEGORY_IN_USE');

    const budgeted = await mkCategory(app, { name: 'Budgeted' });
    await request(app).post('/api/budgets').send({ categoryId: budgeted.id, month: '2026-03', limitCents: 1000 });
    const res2 = await request(app).delete(`/api/categories/${budgeted.id}`);
    expect(res2.status).toBe(409);
    expect(res2.body.error.code).toBe('CATEGORY_IN_USE');
  });
});
