import { test, expect } from '@playwright/test';
import { createCategory, createTx, createBudget, expectError, rnd } from '../helpers';

test.describe('health & routing', () => {
  test('GET /api/health returns ok', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('unknown /api route returns 404 NOT_FOUND envelope', async ({ request }) => {
    await expectError(await request.get(`/api/nope-${rnd()}`), 404, 'NOT_FOUND');
  });

  test('malformed JSON body returns 400 VALIDATION_ERROR', async ({ request }) => {
    const res = await request.post('/api/categories', {
      headers: { 'content-type': 'application/json' },
      data: '{"name": "x", ',
    });
    await expectError(res, 400, 'VALIDATION_ERROR');
  });

  test('SPA fallback serves index.html for client routes', async ({ request }) => {
    for (const path of ['/', '/transactions', '/categories', '/budgets']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()['content-type'], path).toContain('text/html');
    }
  });
});

test.describe('categories', () => {
  test('create returns 201 with full shape and lower-cased color', async ({ request }) => {
    const name = `Groceries ${rnd()}`;
    const res = await request.post('/api/categories', { data: { name: `  ${name}  `, type: 'expense', color: '#AABBCC' } });
    expect(res.status()).toBe(201);
    const c = await res.json();
    expect(c).toMatchObject({ name, type: 'expense', color: '#aabbcc' });
    expect(Number.isInteger(c.id) && c.id > 0).toBe(true);
    expect(typeof c.createdAt).toBe('string');
    expect(typeof c.updatedAt).toBe('string');
    expect(Number.isNaN(Date.parse(c.createdAt))).toBe(false);
  });

  test('get by id, 404 for missing and non-numeric ids', async ({ request }) => {
    const c = await createCategory(request);
    const res = await request.get(`/api/categories/${c.id}`);
    expect(res.status()).toBe(200);
    expect((await res.json()).id).toBe(c.id);
    await expectError(await request.get('/api/categories/99999999'), 404, 'NOT_FOUND');
    await expectError(await request.get('/api/categories/abc'), 404, 'NOT_FOUND');
  });

  test('list is sorted by name case-insensitively and filterable by type', async ({ request }) => {
    const tag = rnd();
    await createCategory(request, { name: `b-${tag}` });
    await createCategory(request, { name: `A-${tag}` });
    await createCategory(request, { name: `c-${tag}`, type: 'income' });
    const all = await (await request.get('/api/categories')).json();
    const names: string[] = all.map((c: any) => c.name);
    const sorted = [...names].sort((x, y) => x.toLowerCase().localeCompare(y.toLowerCase()));
    expect(names.map((n) => n.toLowerCase())).toEqual(sorted.map((n) => n.toLowerCase()));

    const income = await (await request.get('/api/categories?type=income')).json();
    expect(income.length).toBeGreaterThan(0);
    expect(income.every((c: any) => c.type === 'income')).toBe(true);
    expect(income.some((c: any) => c.name === `c-${tag}`)).toBe(true);
  });

  test('invalid type filter returns 400', async ({ request }) => {
    await expectError(await request.get('/api/categories?type=savings'), 400, 'VALIDATION_ERROR');
  });

  const invalid: [string, Record<string, unknown>, string][] = [
    ['missing name', { type: 'expense', color: '#112233' }, 'name'],
    ['blank name', { name: '   ', type: 'expense', color: '#112233' }, 'name'],
    ['name > 40 chars', { name: 'x'.repeat(41), type: 'expense', color: '#112233' }, 'name'],
    ['bad type', { name: 'ok', type: 'savings', color: '#112233' }, 'type'],
    ['bad color', { name: 'ok', type: 'expense', color: 'red' }, 'color'],
    ['short color', { name: 'ok', type: 'expense', color: '#123' }, 'color'],
  ];
  for (const [label, body, fieldName] of invalid) {
    test(`create validation: ${label}`, async ({ request }) => {
      await expectError(await request.post('/api/categories', { data: body }), 400, 'VALIDATION_ERROR', fieldName);
    });
  }

  test('name of exactly 40 chars is accepted', async ({ request }) => {
    const name = `${rnd()}${'y'.repeat(34)}`;
    expect(name.length).toBe(40);
    const res = await request.post('/api/categories', { data: { name, type: 'expense', color: '#112233' } });
    expect(res.status()).toBe(201);
  });

  test('duplicate name within type (case-insensitive) is 409 CONFLICT; other type allowed', async ({ request }) => {
    const name = `Rent ${rnd()}`;
    await createCategory(request, { name, type: 'expense' });
    await expectError(
      await request.post('/api/categories', { data: { name: name.toUpperCase(), type: 'expense', color: '#000000' } }),
      409, 'CONFLICT');
    const other = await request.post('/api/categories', { data: { name, type: 'income', color: '#000000' } });
    expect(other.status()).toBe(201);
  });

  test('patch updates name and color', async ({ request }) => {
    const c = await createCategory(request);
    const newName = `Renamed ${rnd()}`;
    const res = await request.patch(`/api/categories/${c.id}`, { data: { name: newName, color: '#ABCDEF' } });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: c.id, name: newName, color: '#abcdef', type: c.type });
    const again = await (await request.get(`/api/categories/${c.id}`)).json();
    expect(again.name).toBe(newName);
  });

  test('patch cannot change type', async ({ request }) => {
    const c = await createCategory(request, { type: 'expense' });
    await expectError(await request.patch(`/api/categories/${c.id}`, { data: { type: 'income' } }), 400, 'VALIDATION_ERROR', 'type');
    expect((await (await request.get(`/api/categories/${c.id}`)).json()).type).toBe('expense');
  });

  test('patch to a duplicate name is 409; patch validation is 400; missing id is 404', async ({ request }) => {
    const a = await createCategory(request);
    const b = await createCategory(request);
    await expectError(await request.patch(`/api/categories/${b.id}`, { data: { name: a.name.toLowerCase() } }), 409, 'CONFLICT');
    await expectError(await request.patch(`/api/categories/${b.id}`, { data: { color: 'blue' } }), 400, 'VALIDATION_ERROR', 'color');
    await expectError(await request.patch('/api/categories/99999999', { data: { name: 'x' } }), 404, 'NOT_FOUND');
  });

  test('delete unused category: 204 then 404', async ({ request }) => {
    const c = await createCategory(request);
    const res = await request.delete(`/api/categories/${c.id}`);
    expect(res.status()).toBe(204);
    expect((await res.body()).length).toBe(0);
    await expectError(await request.get(`/api/categories/${c.id}`), 404, 'NOT_FOUND');
    await expectError(await request.delete(`/api/categories/${c.id}`), 404, 'NOT_FOUND');
  });

  test('delete category used by a transaction is 409 CATEGORY_IN_USE', async ({ request }) => {
    const c = await createCategory(request);
    await createTx(request, { categoryId: c.id });
    await expectError(await request.delete(`/api/categories/${c.id}`), 409, 'CATEGORY_IN_USE');
    expect((await request.get(`/api/categories/${c.id}`)).status()).toBe(200);
  });

  test('delete category used by a budget is 409 CATEGORY_IN_USE', async ({ request }) => {
    const c = await createCategory(request);
    await createBudget(request, { categoryId: c.id, month: '2333-03', limitCents: 5000 });
    await expectError(await request.delete(`/api/categories/${c.id}`), 409, 'CATEGORY_IN_USE');
  });
});
