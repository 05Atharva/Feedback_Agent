/**
 * Behavioural end-to-end flows (spec §5.2–5.6). Helpers tolerate reasonable control variants
 * (select vs radio, modal vs inline form, in-page vs native confirm). Strict wording/testid
 * compliance is measured separately in tests/contract.
 */
import { test, expect, type Page } from '@playwright/test';
import {
  button, choose, createBudget, createCategory, createTx, deleteAndConfirm, field, formWith, go,
  optionTexts, rnd, rows, search, setMonth, ym,
} from '../helpers';

async function apiTxByDescription(page: Page, description: string) {
  const body = await (await page.request.get(`/api/transactions?q=${encodeURIComponent(description)}`)).json();
  return body.data as any[];
}

test.describe('navigation', () => {
  test('nav links reach every page and deep links load', async ({ page }) => {
    await go(page, '/');
    for (const [name, path] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']] as const) {
      await page.getByTestId('nav').getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path === '/' ? '/$' : path}`));
    }
    await go(page, '/budgets');
    await expect(page.getByTestId('nav')).toBeVisible();
  });
});

test.describe('categories', () => {
  test('create a category through the UI', async ({ page, request }) => {
    const name = `UI cat ${rnd()}`;
    await go(page, '/categories');
    await button(page, 'Add category').click();
    const form = await formWith(page, 'Name');
    await field(form, 'Name').fill(name);
    await choose(form, 'Type', 'income');
    await field(form, 'Color').fill('#ff8800');
    await button(form, 'Save').click();
    await expect(rows(page, 'category-row', name)).toHaveCount(1);
    const all = await (await request.get('/api/categories?type=income')).json();
    const created = all.find((c: any) => c.name === name);
    expect(created).toBeTruthy();
    expect(created.color).toBe('#ff8800');
  });

  test('client-side validation blocks an empty name', async ({ page, request }) => {
    const before = (await (await request.get('/api/categories')).json()).length;
    await go(page, '/categories');
    await button(page, 'Add category').click();
    const form = await formWith(page, 'Name');
    await field(form, 'Name').fill('');
    await button(form, 'Save').click();
    await expect(page.getByTestId('form-error').first()).toBeVisible();
    const after = (await (await request.get('/api/categories')).json()).length;
    expect(after).toBe(before);
  });

  test('edit a category name', async ({ page, request }) => {
    const c = await createCategory(request, { name: `Edit me ${rnd()}` });
    const newName = `Edited ${rnd()}`;
    await go(page, '/categories');
    await rows(page, 'category-row', c.name).getByRole('button', { name: 'Edit', exact: true }).click();
    const form = await formWith(page, 'Name');
    await field(form, 'Name').fill(newName);
    await button(form, 'Save').click();
    await expect(rows(page, 'category-row', newName)).toHaveCount(1);
    expect((await (await request.get(`/api/categories/${c.id}`)).json()).name).toBe(newName);
  });

  test('deleting an unused category removes it', async ({ page, request }) => {
    const c = await createCategory(request, { name: `Delete me ${rnd()}` });
    await go(page, '/categories');
    await deleteAndConfirm(page, rows(page, 'category-row', c.name).first());
    await expect(rows(page, 'category-row', c.name)).toHaveCount(0);
    expect((await request.get(`/api/categories/${c.id}`)).status()).toBe(404);
  });

  test("deleting a category in use shows the server's error and keeps the row", async ({ page, request }) => {
    const c = await createCategory(request, { name: `In use ${rnd()}` });
    await createTx(request, { categoryId: c.id, date: '2151-01-01' });
    const probe = await request.delete(`/api/categories/${c.id}`); // 409, nothing deleted
    const serverMessage: string = (await probe.json()).error.message;
    await go(page, '/categories');
    await deleteAndConfirm(page, rows(page, 'category-row', c.name).first());
    await expect(page.getByTestId('toast').first()).toContainText(serverMessage);
    await expect(rows(page, 'category-row', c.name)).toHaveCount(1);
  });
});

test.describe('transactions', () => {
  test('create an expense through the UI; amount converted to cents and shown as currency', async ({ page, request }) => {
    const c = await createCategory(request, { name: `Tx cat ${rnd()}` });
    const description = `UI coffee ${rnd()}`;
    await go(page, '/transactions');
    await button(page, 'Add transaction').click();
    const form = await formWith(page, 'Description');
    await choose(form, 'Type', 'expense');
    await field(form, 'Amount').fill('1234.50');
    await choose(form, 'Category', c.name, true);
    await field(form, 'Date').fill('2152-03-04');
    await field(form, 'Description').fill(description);
    await field(form, 'Notes').fill('oat milk');
    await button(form, 'Save').click();
    await expect(page.getByTestId('toast').first()).toBeVisible();

    const [t] = await apiTxByDescription(page, description);
    expect(t).toMatchObject({ amountCents: 123450, type: 'expense', categoryId: c.id, date: '2152-03-04', notes: 'oat milk' });
    await search(page, description);
    await expect(rows(page, 'transaction-row', description)).toHaveCount(1);
    await expect(rows(page, 'transaction-row', description)).toContainText('$1,234.50');
  });

  test('category dropdown only offers categories of the selected type', async ({ page, request }) => {
    const tag = rnd();
    const exp = await createCategory(request, { name: `OnlyExp ${tag}`, type: 'expense' });
    const inc = await createCategory(request, { name: `OnlyInc ${tag}`, type: 'income' });
    await go(page, '/transactions');
    await button(page, 'Add transaction').click();
    const form = await formWith(page, 'Description');
    await choose(form, 'Type', 'income');
    await expect.poll(async () => (await optionTexts(form, 'Category')).join('|')).toContain(inc.name);
    expect((await optionTexts(form, 'Category')).join('|')).not.toContain(exp.name);
    await choose(form, 'Type', 'expense');
    await expect.poll(async () => (await optionTexts(form, 'Category')).join('|')).toContain(exp.name);
    expect((await optionTexts(form, 'Category')).join('|')).not.toContain(inc.name);
  });

  test('client-side validation blocks a zero amount', async ({ page, request }) => {
    const c = await createCategory(request);
    const description = `Zero ${rnd()}`;
    await go(page, '/transactions');
    await button(page, 'Add transaction').click();
    const form = await formWith(page, 'Description');
    await choose(form, 'Type', 'expense');
    await field(form, 'Amount').fill('0');
    await choose(form, 'Category', c.name, true);
    await field(form, 'Date').fill('2152-03-04');
    await field(form, 'Description').fill(description);
    await button(form, 'Save').click();
    await expect(page.getByTestId('form-error').first()).toBeVisible();
    expect(await apiTxByDescription(page, description)).toHaveLength(0);
  });

  test('edit a transaction (description and amount)', async ({ page, request }) => {
    const c = await createCategory(request);
    const t = await createTx(request, { categoryId: c.id, description: `Before ${rnd()}`, amountCents: 500, date: '2153-01-01' });
    const after = `After ${rnd()}`;
    await go(page, '/transactions');
    await search(page, t.description);
    await rows(page, 'transaction-row', t.description).getByRole('button', { name: 'Edit', exact: true }).click();
    const form = await formWith(page, 'Description');
    await expect(field(form, 'Amount')).toHaveValue(/^5(\.00?)?$/);
    await field(form, 'Description').fill(after);
    await field(form, 'Amount').fill('7.25');
    await button(form, 'Save').click();
    await expect.poll(async () => (await (await request.get(`/api/transactions/${t.id}`)).json()).description).toBe(after);
    expect((await (await request.get(`/api/transactions/${t.id}`)).json()).amountCents).toBe(725);
  });

  test('delete a transaction with confirmation', async ({ page, request }) => {
    const c = await createCategory(request);
    const t = await createTx(request, { categoryId: c.id, description: `Doomed ${rnd()}`, date: '2153-02-02' });
    await go(page, '/transactions');
    await search(page, t.description);
    await deleteAndConfirm(page, rows(page, 'transaction-row', t.description).first());
    await expect(rows(page, 'transaction-row', t.description)).toHaveCount(0);
    expect((await request.get(`/api/transactions/${t.id}`)).status()).toBe(404);
  });

  test('search and type filter narrow the list', async ({ page, request }) => {
    const tag = rnd();
    const exp = await createCategory(request);
    const inc = await createCategory(request, { type: 'income' });
    await createTx(request, { categoryId: exp.id, description: `Filter ${tag} spend`, date: '2154-01-01' });
    await createTx(request, { categoryId: inc.id, type: 'income', description: `Filter ${tag} earn`, date: '2154-01-02' });
    await go(page, '/transactions');
    await search(page, tag);
    await expect(rows(page, 'transaction-row')).toHaveCount(2);
    await page.getByTestId('filter-type').first().selectOption('expense');
    await expect(rows(page, 'transaction-row')).toHaveCount(1);
    await expect(rows(page, 'transaction-row').first()).toContainText('spend');
  });

  test('pagination shows 20 per page', async ({ page, request }) => {
    const tag = rnd();
    const c = await createCategory(request);
    for (let i = 0; i < 25; i++) {
      await createTx(request, { categoryId: c.id, description: `Page ${tag} ${i}`, date: '2155-01-01' });
    }
    await go(page, '/transactions');
    await search(page, `Page ${tag}`);
    await expect(rows(page, 'transaction-row')).toHaveCount(20);
    await page.getByTestId('pagination-next').first().click();
    await expect(rows(page, 'transaction-row')).toHaveCount(5);
    await page.getByTestId('pagination-prev').first().click();
    await expect(rows(page, 'transaction-row')).toHaveCount(20);
  });

  test('Export CSV downloads the filtered list', async ({ page, request }) => {
    const tag = rnd();
    const c = await createCategory(request);
    await createTx(request, { categoryId: c.id, description: `Csv ${tag} one`, amountCents: 1999, date: '2156-01-01' });
    await go(page, '/transactions');
    await search(page, tag);
    await expect(rows(page, 'transaction-row')).toHaveCount(1);
    const trigger = page.getByRole('button', { name: 'Export CSV', exact: true })
      .or(page.getByRole('link', { name: 'Export CSV', exact: true })).first();
    const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
    const path = await download.path();
    const fs = await import('node:fs');
    const text = fs.readFileSync(path!, 'utf8').replace(/^﻿/, '');
    expect(text.split(/\r?\n/)[0]).toBe('id,date,type,category,description,amount,notes');
    expect(text).toContain(`Csv ${tag} one`);
    expect(text).toContain('19.99');
  });
});

test.describe('dashboard & budgets', () => {
  test('dashboard shows monthly totals for the selected month', async ({ page, request }) => {
    const month = ym(-3);
    const tag = rnd();
    const exp = await createCategory(request, { name: `Dash exp ${tag}` });
    const inc = await createCategory(request, { name: `Dash inc ${tag}`, type: 'income' });
    await createTx(request, { categoryId: inc.id, type: 'income', amountCents: 500000, date: `${month}-05` });
    await createTx(request, { categoryId: exp.id, amountCents: 123450, date: `${month}-06` });
    await go(page, '/');
    await setMonth(page, month);
    await expect(page.getByTestId('summary-income').first()).toContainText('$5,000.00');
    await expect(page.getByTestId('summary-expense').first()).toContainText('$1,234.50');
    await expect(page.getByTestId('summary-net').first()).toContainText('$3,765.50');
    await expect(page.locator('body')).toContainText(exp.name); // chart legend / category breakdown
  });

  test('dashboard shows an empty state for a month without data', async ({ page }) => {
    await go(page, '/');
    await setMonth(page, ym(-11));
    await expect(page.getByTestId('empty-state').first()).toBeVisible();
  });

  test('create, edit and delete a budget through the UI', async ({ page, request }) => {
    const month = ym(-4);
    const c = await createCategory(request, { name: `Budget cat ${rnd()}` });
    await createTx(request, { categoryId: c.id, amountCents: 2500, date: `${month}-10` });
    await go(page, '/budgets');
    await setMonth(page, month);
    await button(page, 'Add budget').click();
    const form = await formWith(page, 'Limit');
    await choose(form, 'Category', c.name, true);
    await field(form, 'Limit').fill('100');
    await button(form, 'Save').click();

    const row = rows(page, 'budget-row', c.name);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('$100.00');
    await expect(row).toContainText('$25.00');
    const [b] = await (await request.get(`/api/budgets?month=${month}`)).json();
    expect(b).toMatchObject({ categoryId: c.id, limitCents: 10000 });

    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const edit = await formWith(page, 'Limit');
    await field(edit, 'Limit').fill('40');
    await button(edit, 'Save').click();
    await expect(row).toContainText('$40.00');
    expect((await (await request.get(`/api/budgets?month=${month}`)).json())[0].limitCents).toBe(4000);

    await deleteAndConfirm(page, row.first());
    await expect(rows(page, 'budget-row', c.name)).toHaveCount(0);
    expect(await (await request.get(`/api/budgets?month=${month}`)).json()).toHaveLength(0);
  });

  test('budget form only offers expense categories', async ({ page, request }) => {
    const tag = rnd();
    const inc = await createCategory(request, { name: `NoBudget ${tag}`, type: 'income' });
    const exp = await createCategory(request, { name: `YesBudget ${tag}`, type: 'expense' });
    await go(page, '/budgets');
    await button(page, 'Add budget').click();
    const form = await formWith(page, 'Limit');
    await expect.poll(async () => (await optionTexts(form, 'Category')).join('|')).toContain(exp.name);
    expect((await optionTexts(form, 'Category')).join('|')).not.toContain(inc.name);
  });
});
