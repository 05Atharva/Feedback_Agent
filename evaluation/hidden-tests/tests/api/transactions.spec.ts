import { test, expect } from '@playwright/test';
import { createCategory, createTx, expectError, rnd, uniqueYear } from '../helpers';

test.describe('transactions CRUD & validation', () => {
  test('create returns 201 with full shape; notes default to null', async ({ request }) => {
    const c = await createCategory(request);
    const res = await request.post('/api/transactions', {
      data: { type: 'expense', amountCents: 1250, categoryId: c.id, date: '2301-02-28', description: '  Coffee beans  ' },
    });
    expect(res.status()).toBe(201);
    const t = await res.json();
    expect(t).toMatchObject({ type: 'expense', amountCents: 1250, categoryId: c.id, date: '2301-02-28', description: 'Coffee beans', notes: null });
    expect(Number.isInteger(t.id)).toBe(true);
    expect(typeof t.createdAt).toBe('string');
    expect(typeof t.updatedAt).toBe('string');
  });

  test('get, patch, delete lifecycle', async ({ request }) => {
    const c = await createCategory(request);
    const t = await createTx(request, { categoryId: c.id, notes: 'first' });
    expect((await (await request.get(`/api/transactions/${t.id}`)).json()).notes).toBe('first');

    const p = await request.patch(`/api/transactions/${t.id}`, { data: { amountCents: 999, description: 'Updated', notes: null } });
    expect(p.status()).toBe(200);
    expect(await p.json()).toMatchObject({ id: t.id, amountCents: 999, description: 'Updated', notes: null, categoryId: c.id });

    const d = await request.delete(`/api/transactions/${t.id}`);
    expect(d.status()).toBe(204);
    await expectError(await request.get(`/api/transactions/${t.id}`), 404, 'NOT_FOUND');
    await expectError(await request.delete(`/api/transactions/${t.id}`), 404, 'NOT_FOUND');
    await expectError(await request.patch(`/api/transactions/${t.id}`, { data: { amountCents: 5 } }), 404, 'NOT_FOUND');
  });

  const badAmounts: [string, unknown][] = [['zero', 0], ['negative', -5], ['fraction', 12.5], ['too large', 100000001], ['string', '1250']];
  for (const [label, amount] of badAmounts) {
    test(`amountCents validation: ${label}`, async ({ request }) => {
      const c = await createCategory(request);
      const res = await request.post('/api/transactions', {
        data: { type: 'expense', amountCents: amount, categoryId: c.id, date: '2301-01-01', description: 'x' },
      });
      await expectError(res, 400, 'VALIDATION_ERROR', 'amountCents');
    });
  }

  test('amountCents bounds 1 and 100000000 are accepted', async ({ request }) => {
    const c = await createCategory(request);
    await createTx(request, { categoryId: c.id, amountCents: 1 });
    await createTx(request, { categoryId: c.id, amountCents: 100000000 });
  });

  const badDates = ['2026-02-30', '2026-13-01', '2026-1-5', '15/01/2026', ''];
  for (const date of badDates) {
    test(`date validation: "${date}"`, async ({ request }) => {
      const c = await createCategory(request);
      const res = await request.post('/api/transactions', {
        data: { type: 'expense', amountCents: 100, categoryId: c.id, date, description: 'x' },
      });
      await expectError(res, 400, 'VALIDATION_ERROR', 'date');
    });
  }

  test('leap day 2028-02-29 is a valid date', async ({ request }) => {
    const c = await createCategory(request);
    await createTx(request, { categoryId: c.id, date: '2028-02-29' });
  });

  test('description validation: blank and > 120 chars', async ({ request }) => {
    const c = await createCategory(request);
    for (const description of ['   ', 'd'.repeat(121)]) {
      const res = await request.post('/api/transactions', {
        data: { type: 'expense', amountCents: 100, categoryId: c.id, date: '2301-01-01', description },
      });
      await expectError(res, 400, 'VALIDATION_ERROR', 'description');
    }
  });

  test('notes longer than 500 chars rejected', async ({ request }) => {
    const c = await createCategory(request);
    const res = await request.post('/api/transactions', {
      data: { type: 'expense', amountCents: 100, categoryId: c.id, date: '2301-01-01', description: 'x', notes: 'n'.repeat(501) },
    });
    await expectError(res, 400, 'VALIDATION_ERROR', 'notes');
  });

  test('missing required fields list each field in details', async ({ request }) => {
    const res = await request.post('/api/transactions', { data: {} });
    const body = await expectError(res, 400, 'VALIDATION_ERROR');
    const fields = body.error.details.map((d: any) => String(d.field));
    for (const f of ['type', 'amountCents', 'categoryId', 'date', 'description']) {
      expect(fields.some((x: string) => x === f || x.endsWith(`.${f}`)), `missing ${f} in ${fields}`).toBe(true);
    }
  });

  test('category type must match transaction type', async ({ request }) => {
    const income = await createCategory(request, { type: 'income' });
    const res = await request.post('/api/transactions', {
      data: { type: 'expense', amountCents: 100, categoryId: income.id, date: '2301-01-01', description: 'x' },
    });
    await expectError(res, 400, 'VALIDATION_ERROR', 'categoryId');
  });

  test('non-existent category is 400 on categoryId', async ({ request }) => {
    const res = await request.post('/api/transactions', {
      data: { type: 'expense', amountCents: 100, categoryId: 99999999, date: '2301-01-01', description: 'x' },
    });
    await expectError(res, 400, 'VALIDATION_ERROR', 'categoryId');
  });

  test('patch validates the resulting record (type change without matching category)', async ({ request }) => {
    const c = await createCategory(request, { type: 'expense' });
    const t = await createTx(request, { categoryId: c.id, type: 'expense' });
    await expectError(await request.patch(`/api/transactions/${t.id}`, { data: { type: 'income' } }), 400, 'VALIDATION_ERROR');
    const inc = await createCategory(request, { type: 'income' });
    const ok = await request.patch(`/api/transactions/${t.id}`, { data: { type: 'income', categoryId: inc.id } });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({ type: 'income', categoryId: inc.id });
  });
});

test.describe('transactions list: filters, sort, pagination', () => {
  test('default sort is -date with ties by id desc; envelope fields present', async ({ request }) => {
    const y = uniqueYear();
    const c = await createCategory(request);
    const tag = rnd();
    const a = await createTx(request, { categoryId: c.id, date: `${y}-03-01`, description: `${tag} a` });
    const b = await createTx(request, { categoryId: c.id, date: `${y}-03-05`, description: `${tag} b` });
    const c2 = await createTx(request, { categoryId: c.id, date: `${y}-03-05`, description: `${tag} c` });
    const res = await request.get(`/api/transactions?q=${tag}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    expect(body.data.map((t: any) => t.id)).toEqual([c2.id, b.id, a.id]);
  });

  test('filter by type, categoryId, date range (inclusive), amount range', async ({ request }) => {
    const y = uniqueYear();
    const tag = rnd();
    const e1 = await createCategory(request);
    const e2 = await createCategory(request);
    const inc = await createCategory(request, { type: 'income' });
    await createTx(request, { categoryId: e1.id, date: `${y}-01-01`, amountCents: 100, description: `${tag} 1` });
    await createTx(request, { categoryId: e1.id, date: `${y}-01-31`, amountCents: 500, description: `${tag} 2` });
    await createTx(request, { categoryId: e2.id, date: `${y}-02-01`, amountCents: 900, description: `${tag} 3` });
    await createTx(request, { categoryId: inc.id, type: 'income', date: `${y}-01-15`, amountCents: 5000, description: `${tag} 4` });

    const get = async (qs: string) => (await (await request.get(`/api/transactions?q=${tag}&${qs}`)).json());
    expect((await get('type=income')).total).toBe(1);
    expect((await get('type=expense')).total).toBe(3);
    expect((await get(`categoryId=${e1.id}`)).total).toBe(2);
    expect((await get(`from=${y}-01-01&to=${y}-01-31`)).total).toBe(3);
    expect((await get(`from=${y}-01-31&to=${y}-02-01`)).total).toBe(2);
    expect((await get('minAmount=500&maxAmount=900')).total).toBe(2);
    expect((await get(`type=expense&minAmount=500&from=${y}-02-01`)).total).toBe(1);
  });

  test('q matches description or notes, case-insensitively', async ({ request }) => {
    const tag = rnd();
    const c = await createCategory(request);
    await createTx(request, { categoryId: c.id, description: `Lunch ${tag.toUpperCase()}` });
    await createTx(request, { categoryId: c.id, description: 'Other', notes: `note ${tag}` });
    await createTx(request, { categoryId: c.id, description: 'Unrelated' });
    const body = await (await request.get(`/api/transactions?q=${tag.toLowerCase()}`)).json();
    expect(body.total).toBe(2);
  });

  test('sort by amount ascending and descending', async ({ request }) => {
    const tag = rnd();
    const c = await createCategory(request);
    for (const amt of [300, 100, 200]) await createTx(request, { categoryId: c.id, amountCents: amt, description: `${tag} ${amt}` });
    const asc = await (await request.get(`/api/transactions?q=${tag}&sort=amount`)).json();
    expect(asc.data.map((t: any) => t.amountCents)).toEqual([100, 200, 300]);
    const desc = await (await request.get(`/api/transactions?q=${tag}&sort=-amount`)).json();
    expect(desc.data.map((t: any) => t.amountCents)).toEqual([300, 200, 100]);
    const dateAsc = await (await request.get(`/api/transactions?q=${tag}&sort=date`)).json();
    expect(dateAsc.data.length).toBe(3);
  });

  test('pagination returns correct slices and total; page past end is empty', async ({ request }) => {
    const tag = rnd();
    const y = uniqueYear();
    const c = await createCategory(request);
    for (let i = 1; i <= 7; i++) {
      await createTx(request, { categoryId: c.id, date: `${y}-05-${String(i).padStart(2, '0')}`, description: `${tag} ${i}` });
    }
    const p1 = await (await request.get(`/api/transactions?q=${tag}&pageSize=3&page=1`)).json();
    const p3 = await (await request.get(`/api/transactions?q=${tag}&pageSize=3&page=3`)).json();
    const p9 = await (await request.get(`/api/transactions?q=${tag}&pageSize=3&page=9`)).json();
    expect(p1).toMatchObject({ page: 1, pageSize: 3, total: 7 });
    expect(p1.data.map((t: any) => t.date)).toEqual([`${y}-05-07`, `${y}-05-06`, `${y}-05-05`]);
    expect(p3.data.length).toBe(1);
    expect(p3.data[0].date).toBe(`${y}-05-01`);
    expect(p9).toMatchObject({ data: [], total: 7, page: 9 });
  });

  const badQueries = ['sort=name', 'pageSize=0', 'pageSize=101', 'page=0', 'from=2026-02-30', 'from=2026-05-01&to=2026-04-01', 'type=other', 'minAmount=abc'];
  for (const qs of badQueries) {
    test(`invalid list query "${qs}" returns 400`, async ({ request }) => {
      await expectError(await request.get(`/api/transactions?${qs}`), 400, 'VALIDATION_ERROR');
    });
  }
});

test.describe('CSV export', () => {
  test('header, content type, amount formatting, category name, RFC 4180 quoting, filters', async ({ request }) => {
    const tag = rnd();
    const y = uniqueYear();
    const c = await createCategory(request, { name: `Food, Drink ${tag}` });
    await createTx(request, { categoryId: c.id, amountCents: 1250, date: `${y}-04-02`, description: `Pizza "large" ${tag}`, notes: 'line1\nline2' });
    await createTx(request, { categoryId: c.id, amountCents: 5, date: `${y}-04-01`, description: `Gum ${tag}` });
    await createTx(request, { categoryId: c.id, amountCents: 700, date: `${y + 1}-01-01`, description: `Out of range ${tag}` });

    const res = await request.get(`/api/transactions/export.csv?q=${tag}&from=${y}-01-01&to=${y}-12-31`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/csv');
    const text = (await res.text()).replace(/^﻿/, '');
    const lines = text.split(/\r?\n/);
    expect(lines[0]).toBe('id,date,type,category,description,amount,notes');
    expect(text).not.toContain('Out of range');
    expect(text).toContain(`"Food, Drink ${tag}"`);
    expect(text).toContain(`"Pizza ""large"" ${tag}"`);
    expect(text).toContain('12.50');
    expect(text).toContain('0.05');
    expect(text).toContain('"line1\nline2"');
    // default sort -date: Pizza (04-02) before Gum (04-01)
    expect(text.indexOf('Pizza')).toBeLessThan(text.indexOf('Gum'));
  });
});
