/**
 * Strict checks of spec §5.7 (testability & accessibility contract). Each test = one clause.
 */
import { test, expect } from '@playwright/test';
import { button, createBudget, createCategory, createTx, formWith, go, rnd, setMonth, ym } from '../helpers';


let tag = '';
test.beforeAll(async ({ request }) => {
  tag = rnd();
  const c = await createCategory(request, { name: `Contract ${tag}` });
  for (let i = 0; i < 22; i++) {
    await createTx(request, { categoryId: c.id, description: `Contract tx ${tag} ${i}`, date: '2150-01-10' });
  }
  await createBudget(request, { categoryId: c.id, month: ym(0), limitCents: 10000 });
});

test('nav testid with links Dashboard, Transactions, Categories, Budgets', async ({ page }) => {
  await go(page, '/');
  const nav = page.getByTestId('nav');
  await expect(nav).toBeVisible();
  for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(1);
  }
});

test('dashboard: month-select and summary-income/expense/net testids', async ({ page }) => {
  await go(page, '/');
  await expect(page.getByTestId('month-select').first()).toBeVisible();
  for (const id of ['summary-income', 'summary-expense', 'summary-net']) {
    await expect(page.getByTestId(id).first()).toBeVisible();
    await expect(page.getByTestId(id).first()).toContainText('$');
  }
});

test('dashboard month-select value is YYYY-MM and defaults to current month', async ({ page }) => {
  await go(page, '/');
  await expect(page.getByTestId('month-select').first()).toHaveValue(ym(0));
});

test('transactions: search-input, filter-type options, Add transaction, Export CSV', async ({ page }) => {
  await go(page, '/transactions');
  await expect(page.getByTestId('search-input').first()).toBeVisible();
  const ft = page.getByTestId('filter-type').first();
  await expect(ft).toBeVisible();
  const values = await ft.evaluate((s: HTMLSelectElement) => Array.from(s.options).map((o) => o.value));
  expect(values.sort()).toEqual(['', 'expense', 'income']);
  await expect(button(page, 'Add transaction')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export CSV', exact: true }).or(page.getByRole('link', { name: 'Export CSV', exact: true })).first()).toBeVisible();
});

test('transactions: transaction-row, Edit and Delete accessible names, pagination testids', async ({ page }) => {
  await go(page, '/transactions');
  const row = page.getByTestId('transaction-row').first();
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(1);
  await expect(row.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(1);
  await expect(page.getByTestId('pagination-next').first()).toBeVisible();
  await expect(page.getByTestId('pagination-prev').first()).toBeAttached();
});

test('transaction form labels: Type, Amount, Category, Date, Description, Notes + Save/Cancel', async ({ page }) => {
  await go(page, '/transactions');
  await button(page, 'Add transaction').click();
  const form = await formWith(page, 'Description');
  for (const label of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
    await expect(form.getByLabel(label, { exact: true }).first(), label).toBeVisible();
  }
  await expect(button(form, 'Save')).toBeVisible();
  await expect(button(form, 'Cancel')).toBeVisible();
});

test('form-error appears when submitting an empty transaction form', async ({ page }) => {
  await go(page, '/transactions');
  await button(page, 'Add transaction').click();
  const form = await formWith(page, 'Description');
  await button(form, 'Save').click();
  await expect(page.getByTestId('form-error').first()).toBeVisible();
});

test('categories: Add category, category-row, form labels Name/Type/Color', async ({ page }) => {
  await go(page, '/categories');
  await expect(page.getByTestId('category-row').first()).toBeVisible();
  await button(page, 'Add category').click();
  const form = await formWith(page, 'Name');
  for (const label of ['Name', 'Type', 'Color']) {
    await expect(form.getByLabel(label, { exact: true }).first(), label).toBeVisible();
  }
});

test('category type control is disabled when editing', async ({ page }) => {
  await go(page, '/categories');
  const row = page.getByTestId('category-row').filter({ hasText: `Contract ${tag}` }).first();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = await formWith(page, 'Name');
  const type = form.getByLabel('Type', { exact: true }).first();
  if (await type.count()) {
    await expect(type).toBeDisabled();
  } else {
    // radio-group implementation: every type radio must be disabled
    const radios = form.getByRole('radio');
    const n = await radios.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(radios.nth(i)).toBeDisabled();
  }
});

test('budgets: month-select, Add budget, budget-row, form labels Category/Limit', async ({ page }) => {
  await go(page, '/budgets');
  await expect(page.getByTestId('month-select').first()).toBeVisible();
  await expect(page.getByTestId('month-select').first()).toHaveValue(ym(0));
  await expect(page.getByTestId('budget-row').first()).toBeVisible();
  await button(page, 'Add budget').click();
  const form = await formWith(page, 'Limit');
  for (const label of ['Category', 'Limit']) {
    await expect(form.getByLabel(label, { exact: true }).first(), label).toBeVisible();
  }
});

test('empty-state shown on budgets page for a month without budgets', async ({ page }) => {
  await go(page, '/budgets');
  await setMonth(page, ym(-10));
  await expect(page.getByTestId('empty-state').first()).toBeVisible();
});

test('toast shows a message after creating a category', async ({ page }) => {
  await go(page, '/categories');
  await button(page, 'Add category').click();
  const form = await formWith(page, 'Name');
  await form.getByLabel('Name', { exact: true }).first().fill(`Toast ${rnd()}`);
  await form.getByLabel('Color', { exact: true }).first().fill('#336699').catch(() => {});
  await button(form, 'Save').click();
  await expect(page.getByTestId('toast').first()).toBeVisible();
  await expect(page.getByTestId('toast').first()).not.toHaveText(/^\s*$/);
});
