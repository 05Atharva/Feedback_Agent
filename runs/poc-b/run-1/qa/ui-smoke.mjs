#!/usr/bin/env node
// Browser smoke test for Ledgerly (spec 5.7 contract).
// Run from the repository root:
//   node runs/poc-b/run-1/qa/ui-smoke.mjs <seededBaseUrl> <emptyBaseUrl>
//   e.g. http://localhost:4310 http://localhost:4311
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(path.resolve('tools/package.json'));
const { chromium } = require('playwright');

const SEEDED = process.argv[2] ?? 'http://localhost:4310';
const EMPTY = process.argv[3] ?? 'http://localhost:4311';
const T = 8000;

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log(`PASS  ${name}`);
  } catch (e) {
    results.push([false, name]);
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 4).join('\n      ')}`);
  }
}
function assert(c, msg) { if (!c) throw new Error(msg); }
const eq = (a, b, msg = '') => assert(a === b, `${msg} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
const usd = (c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const nowMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const api = async (base, p, init) => {
  const r = await fetch(base + p, { headers: { 'content-type': 'application/json' }, ...init });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
};

const browser = await chromium.launch();
const consoleErrors = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // browser-generated line for intentional 4xx responses; the UI behaviour is checked separately
    if (/Failed to load resource: the server responded with a status of 4\d\d/.test(t)) return;
    consoleErrors.push(`[${tag}] ${t}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${tag}] pageerror: ${e.message}`));
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
watch(page, 'desktop');
const go = async (p, base = SEEDED) => { await page.goto(base + p); await page.waitForLoadState('networkidle'); };
const toast = (text) => page.getByTestId('toast').filter({ hasText: text }).first();
const rows = () => page.getByTestId('transaction-row');

// ---------- Nav ----------
await check('nav: container + four links navigate', async () => {
  await go('/');
  const nav = page.getByTestId('nav');
  await nav.waitFor({ timeout: T });
  const targets = { Dashboard: '/', Transactions: '/transactions', Categories: '/categories', Budgets: '/budgets' };
  for (const [name, p] of Object.entries(targets)) {
    await nav.getByRole('link', { name, exact: true }).click();
    await page.waitForURL((u) => u.pathname === p, { timeout: T });
  }
});
await check('SPA fallback: deep link /transactions served', async () => {
  await go('/transactions');
  await rows().first().waitFor({ timeout: T });
});

// ---------- Dashboard ----------
await check('dashboard: month-select is input[type=month] defaulting to current month', async () => {
  await go('/');
  const ms = page.getByTestId('month-select');
  eq(await ms.evaluate((e) => e.tagName + ':' + e.type), 'INPUT:month');
  eq(await ms.inputValue(), nowMonth());
});
async function summaryMatches(month) {
  const s = (await api(SEEDED, `/api/summary?month=${month}`)).body;
  const exp = { 'summary-income': usd(s.incomeCents), 'summary-expense': usd(s.expenseCents), 'summary-net': usd(s.netCents) };
  for (const [id, val] of Object.entries(exp)) {
    await page.waitForFunction(([i, v]) => document.querySelector(`[data-testid=${i}]`)?.textContent?.trim() === v, [id, val], { timeout: T }).catch(() => {});
    const txt = (await page.getByTestId(id).innerText()).trim();
    assert(/^-?\$[\d,]+\.\d{2}$/.test(txt), `${id} format "${txt}"`);
    eq(txt, val, id);
  }
}
await check('dashboard: summary cards format and equal /api/summary', () => summaryMatches(nowMonth()));
await check('dashboard: changing month updates the cards', async () => {
  const [y, m] = nowMonth().split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  const prev = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const before = await page.getByTestId('summary-expense').innerText();
  await page.getByTestId('month-select').fill(prev);
  await summaryMatches(prev);
  assert(before !== (await page.getByTestId('summary-expense').innerText()), 'value did not change');
});
await check('dashboard: not empty-state with seeded data', async () => {
  await go('/');
  await page.getByTestId('summary-income').waitFor({ timeout: T });
  eq(await page.getByTestId('empty-state').count(), 0);
});

// ---------- Transactions ----------
await go('/transactions');
await check('transactions: 20 rows on page 1', async () => {
  await rows().first().waitFor({ timeout: T });
  eq(await rows().count(), 20);
});
await check('transactions: pagination next/prev', async () => {
  const firstText = await rows().first().innerText();
  await page.getByTestId('pagination-next').click();
  await page.waitForFunction((t) => document.querySelector('[data-testid=transaction-row]')?.innerText !== t, firstText, { timeout: T });
  await page.getByTestId('pagination-prev').click();
  await page.waitForFunction((t) => document.querySelector('[data-testid=transaction-row]')?.innerText === t, firstText, { timeout: T });
  assert(await page.getByTestId('pagination-prev').isDisabled(), 'prev should be disabled on page 1');
});
await check('transactions: pagination-next disabled on last page', async () => {
  const total = (await api(SEEDED, '/api/transactions?pageSize=1')).body.total;
  const pages = Math.ceil(total / 20);
  for (let i = 1; i < pages; i++) {
    await page.getByTestId('pagination-next').click();
    await page.getByText(new RegExp(`Page ${i + 1} of`)).waitFor({ timeout: T });
  }
  assert(await page.getByTestId('pagination-next').isDisabled(), 'next should be disabled');
  eq(await rows().count(), total - (pages - 1) * 20, 'last page row count');
});
await check('transactions: search-input filters', async () => {
  await go('/transactions');
  const q = 'sushi';
  const expected = (await api(SEEDED, `/api/transactions?q=${q}&pageSize=100`)).body.total;
  assert(expected > 0 && expected < 20, 'seed lacks sushi');
  await page.getByTestId('search-input').fill(q);
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid=transaction-row]').length === n, expected, { timeout: T });
  for (const t of await rows().allInnerTexts()) assert(/sushi/i.test(t), 'row not matching: ' + t);
});
await check('transactions: filter-type options and filtering', async () => {
  await go('/transactions');
  const sel = page.getByTestId('filter-type');
  eq(await sel.evaluate((e) => e.tagName), 'SELECT');
  eq(JSON.stringify(await sel.evaluate((e) => [...e.options].map((o) => o.value))), JSON.stringify(['', 'expense', 'income']));
  await sel.selectOption('income');
  await page.waitForFunction(() => { const r = [...document.querySelectorAll('[data-testid=transaction-row]')]; return r.length > 0 && r.every((x) => /Income/.test(x.innerText)); }, null, { timeout: T });
  await sel.selectOption('expense');
  await page.waitForFunction(() => { const r = [...document.querySelectorAll('[data-testid=transaction-row]')]; return r.length > 0 && r.every((x) => /Expense/.test(x.innerText)); }, null, { timeout: T });
});

await go('/transactions');
await rows().first().waitFor({ timeout: T });
const addTx = () => page.getByRole('button', { name: 'Add transaction', exact: true });
const dialog = () => page.getByRole('dialog');
await check('transactions: Add transaction opens form with labelled fields', async () => {
  await addTx().click();
  await dialog().waitFor({ timeout: T });
  for (const l of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
    eq(await dialog().getByLabel(l, { exact: true }).count(), 1, `label ${l}`);
    eq(await page.getByLabel(l, { exact: true }).count(), 1, `page-wide label ${l}`);
  }
});
await check('transactions: Category options match selected type', async () => {
  const cats = (await api(SEEDED, '/api/categories')).body;
  for (const type of ['expense', 'income']) {
    await page.getByLabel('Type', { exact: true }).selectOption(type);
    const names = (await page.getByLabel('Category', { exact: true }).locator('option').allInnerTexts()).filter((n) => !/^Select/.test(n)).sort();
    eq(JSON.stringify(names), JSON.stringify(cats.filter((c) => c.type === type).map((c) => c.name).sort()), type);
  }
});
await check('transactions: empty submit shows form-errors', async () => {
  await page.getByLabel('Type', { exact: true }).selectOption('expense');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  const n = await dialog().getByTestId('form-error').count();
  assert(n >= 3, `expected >=3 form-errors, got ${n}`);
});
await check('transactions: description >120 chars rejected client-side', async () => {
  await page.getByLabel('Description', { exact: true }).fill('x'.repeat(121));
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  const v = await page.getByLabel('Description', { exact: true }).inputValue();
  assert(v.length <= 120 || (await dialog().getByTestId('form-error').filter({ hasText: /120/ }).count()) > 0, `121 chars accepted silently (len ${v.length})`);
});
await check('transactions: Cancel closes dialog', async () => {
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
});
const DESC = 'QA smoke tx';
await check('transactions: valid create shows toast and row with $12.50', async () => {
  await addTx().click();
  await dialog().waitFor({ timeout: T });
  await page.getByLabel('Type', { exact: true }).selectOption('expense');
  await page.getByLabel('Amount', { exact: true }).fill('12.50');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Groceries' });
  await page.getByLabel('Date', { exact: true }).fill('2026-11-15');
  await page.getByLabel('Description', { exact: true }).fill(DESC);
  await page.getByLabel('Notes', { exact: true }).fill('note, with "quotes"');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/added|created|saved/i).waitFor({ timeout: T });
  await dialog().waitFor({ state: 'detached', timeout: T });
  await page.getByTestId('search-input').fill(DESC);
  await rows().filter({ hasText: DESC }).first().waitFor({ timeout: T });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=transaction-row]').length === 1, null, { timeout: T });
  assert((await rows().first().innerText()).includes('$12.50'), 'row lacks $12.50');
  const api1 = (await api(SEEDED, `/api/transactions?q=${encodeURIComponent(DESC)}`)).body.data[0];
  eq(api1.amountCents, 1250, 'cents stored');
});
await check('transactions: Edit pre-fills and Save updates', async () => {
  await rows().first().getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog().waitFor({ timeout: T });
  eq(await page.getByLabel('Amount', { exact: true }).inputValue(), '12.50', 'amount prefill');
  eq(await page.getByLabel('Description', { exact: true }).inputValue(), DESC, 'desc prefill');
  eq(await page.getByLabel('Date', { exact: true }).inputValue(), '2026-11-15', 'date prefill');
  eq(await page.getByLabel('Notes', { exact: true }).inputValue(), 'note, with "quotes"', 'notes prefill');
  await page.getByLabel('Amount', { exact: true }).fill('1234.5');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/updated/i).waitFor({ timeout: T });
  await rows().filter({ hasText: '$1,234.50' }).first().waitFor({ timeout: T });
});
await check('transactions: Export CSV downloads file with exact header and quoting', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: T }), page.getByRole('button', { name: 'Export CSV', exact: true }).click()]);
  const stream = await dl.createReadStream();
  let s = ''; for await (const c of stream) s += c;
  eq(s.split(/\r?\n/)[0], 'id,date,type,category,description,amount,notes');
  assert(s.includes('"note, with ""quotes"""'), 'notes quoting');
  assert(s.includes('1234.50'), 'filtered row present with 2-decimal amount');
  eq(s.trim().split(/\r?\n/).length, 2, 'only filtered rows exported (header + 1)');
});
await check('transactions: Delete -> Cancel keeps row; Confirm removes with toast', async () => {
  await rows().first().getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog().waitFor({ timeout: T });
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
  eq(await rows().count(), 1);
  await rows().first().getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await toast(/deleted/i).waitFor({ timeout: T });
  await page.getByTestId('empty-state').waitFor({ timeout: T });
  eq(await rows().count(), 0);
});

// ---------- Categories ----------
await go('/categories');
const crow = () => page.getByTestId('category-row');
const addCat = () => page.getByRole('button', { name: 'Add category', exact: true });
await check('categories: rows with swatches and colors', async () => {
  await crow().first().waitFor({ timeout: T });
  const apiN = (await api(SEEDED, '/api/categories')).body.length;
  eq(await crow().count(), apiN);
  const bg = await crow().first().locator('span[style*="background"]').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  assert(/^rgb/.test(bg) && bg !== 'rgba(0, 0, 0, 0)', 'swatch has color ' + bg);
});
await check('categories: Add category form labels Name/Type/Color; create works', async () => {
  await addCat().click();
  await dialog().waitFor({ timeout: T });
  for (const l of ['Name', 'Type']) eq(await page.getByLabel(l, { exact: true }).count(), 1, 'label ' + l);
  await page.getByLabel('Name', { exact: true }).fill('QA Cat');
  await page.getByLabel('Type', { exact: true }).selectOption('expense');
  await dialog().locator('input[type=color]').fill('#aabbcc');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/added/i).waitFor({ timeout: T });
  await crow().filter({ hasText: 'QA Cat' }).first().waitFor({ timeout: T });
  const c = (await api(SEEDED, '/api/categories?type=expense')).body.find((x) => x.name === 'QA Cat');
  eq(c.color, '#aabbcc', 'color stored lowercase');
});
await check('categories: Color field reachable by getByLabel(Color) and is an input', async () => {
  await addCat().click();
  await dialog().waitFor({ timeout: T });
  const n = await page.getByLabel('Color', { exact: true }).count();
  const tag = n ? await page.getByLabel('Color', { exact: true }).evaluate((e) => e.tagName + ':' + e.type) : 'none';
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
  eq(n, 1, 'label Color matches');
  eq(tag, 'INPUT:color');
});
await check('categories: client validation: empty and 41-char name', async () => {
  await addCat().click();
  await dialog().waitFor({ timeout: T });
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  assert((await dialog().getByTestId('form-error').count()) >= 1, 'empty name error');
  await page.getByLabel('Name', { exact: true }).fill('n'.repeat(41));
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  assert((await dialog().getByTestId('form-error').filter({ hasText: /40/ }).count()) >= 1, '41-char error');
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
});
await check('categories: duplicate name (case-insensitive) shows visible server error', async () => {
  await addCat().click();
  await dialog().waitFor({ timeout: T });
  await page.getByLabel('Name', { exact: true }).fill('qa cat');
  await page.getByLabel('Type', { exact: true }).selectOption('expense');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/exist|already|duplicate|conflict/i).waitFor({ timeout: T });
  await dialog().waitFor({ timeout: T });
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
});
await check('categories: same name in other type is allowed', async () => {
  await addCat().click();
  await page.getByLabel('Name', { exact: true }).fill('QA Cat');
  await page.getByLabel('Type', { exact: true }).selectOption('income');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/added/i).waitFor({ timeout: T });
  await crow().filter({ hasText: 'QA Cat' }).nth(1).waitFor({ timeout: T });
});
await check('categories: edit has Type disabled, rename saves', async () => {
  await crow().filter({ hasText: 'QA Cat' }).first().getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog().waitFor({ timeout: T });
  assert(await page.getByLabel('Type', { exact: true }).isDisabled(), 'Type not disabled');
  assert((await page.getByLabel('Name', { exact: true }).inputValue()).startsWith('QA Cat'), 'prefill');
  await page.getByLabel('Name', { exact: true }).fill('QA Renamed');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/updated/i).waitFor({ timeout: T });
  await crow().filter({ hasText: 'QA Renamed' }).first().waitFor({ timeout: T });
});
await check('categories: deleting in-use category shows CATEGORY_IN_USE message in toast', async () => {
  const cat = (await api(SEEDED, '/api/categories')).body.find((c) => c.name === 'Groceries');
  const server = await api(SEEDED, `/api/categories/${cat.id}`, { method: 'DELETE' });
  eq(server.status, 409);
  await crow().filter({ hasText: 'Groceries' }).first().getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByTestId('toast').filter({ hasText: server.body.error.message }).first().waitFor({ timeout: T });
  await crow().filter({ hasText: 'Groceries' }).first().waitFor({ timeout: T });
});
await check('categories: deleting unused category works', async () => {
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: T });
  await crow().filter({ hasText: 'QA Renamed' }).first().getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await toast(/deleted/i).waitFor({ timeout: T });
  await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid=category-row]')].some((r) => r.innerText.includes('QA Renamed')), null, { timeout: T });
});

// ---------- Budgets ----------
await go('/budgets');
const brow = () => page.getByTestId('budget-row');
await check('budgets: month-select defaults to current month; budget rows match API', async () => {
  eq(await page.getByTestId('month-select').inputValue(), nowMonth());
  await brow().first().waitFor({ timeout: T });
  const n = (await api(SEEDED, `/api/budgets?month=${nowMonth()}`)).body.length;
  eq(await brow().count(), n);
});
await check('budgets: month with no budgets shows empty-state, switching back reloads rows', async () => {
  await page.getByTestId('month-select').fill('2020-01');
  await page.getByTestId('empty-state').waitFor({ timeout: T });
  await page.getByTestId('month-select').fill(nowMonth());
  await brow().first().waitFor({ timeout: T });
});
const catName = 'QA Budget Cat';
await api(SEEDED, '/api/categories', { method: 'POST', body: JSON.stringify({ name: catName, type: 'expense', color: '#123456' }) });
await api(SEEDED, '/api/categories', { method: 'POST', body: JSON.stringify({ name: 'QA Income Cat', type: 'income', color: '#654321' }) });
await go('/budgets');
await brow().first().waitFor({ timeout: T });
const addBudget = () => page.getByRole('button', { name: 'Add budget', exact: true });
await check('budgets: form labels Category/Limit; Category lists only expense categories', async () => {
  await addBudget().click();
  await dialog().waitFor({ timeout: T });
  for (const l of ['Category', 'Limit']) eq(await page.getByLabel(l, { exact: true }).count(), 1, 'label ' + l);
  const opts = await page.getByLabel('Category', { exact: true }).locator('option').allInnerTexts();
  assert(opts.includes(catName), 'expense cat missing');
  assert(!opts.includes('QA Income Cat') && !opts.includes('Salary'), 'income category offered: ' + opts.join('|'));
});
await check('budgets: empty submit shows form-errors', async () => {
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  assert((await dialog().getByTestId('form-error').count()) >= 2, 'expected 2 errors');
});
await check('budgets: create shows toast and row', async () => {
  await page.getByLabel('Category', { exact: true }).selectOption({ label: catName });
  await page.getByLabel('Limit', { exact: true }).fill('250');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/added/i).waitFor({ timeout: T });
  const r = brow().filter({ hasText: catName }).first();
  await r.waitFor({ timeout: T });
  assert((await r.innerText()).includes('$250.00'), 'limit shown');
});
await check('budgets: duplicate shows visible error', async () => {
  await addBudget().click();
  await dialog().waitFor({ timeout: T });
  await page.getByLabel('Category', { exact: true }).selectOption({ label: catName });
  await page.getByLabel('Limit', { exact: true }).fill('10');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/exist|already|duplicate|conflict/i).waitFor({ timeout: T });
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog().waitFor({ state: 'detached', timeout: T });
});
await check('budgets: edit limit', async () => {
  await brow().filter({ hasText: catName }).first().getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog().waitFor({ timeout: T });
  eq(await page.getByLabel('Limit', { exact: true }).inputValue(), '250.00', 'limit prefill');
  await page.getByLabel('Limit', { exact: true }).fill('300.25');
  await dialog().getByRole('button', { name: 'Save', exact: true }).click();
  await toast(/updated/i).waitFor({ timeout: T });
  await brow().filter({ hasText: catName }).filter({ hasText: '$300.25' }).first().waitFor({ timeout: T });
});
await check('budgets: delete with Confirm', async () => {
  await brow().filter({ hasText: catName }).first().getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await toast(/deleted/i).waitFor({ timeout: T });
  await page.waitForFunction((n) => ![...document.querySelectorAll('[data-testid=budget-row]')].some((r) => r.innerText.includes(n)), catName, { timeout: T });
});

// ---------- Keyboard ----------
await check('keyboard: Tab reaches nav links and Add buttons', async () => {
  for (const [p, addName] of [['/transactions', 'Add transaction'], ['/categories', 'Add category'], ['/budgets', 'Add budget']]) {
    await go(p);
    await page.evaluate(() => document.activeElement?.blur());
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      seen.add(await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').trim()));
    }
    for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets', addName]) assert([...seen].some((s) => s === n), `${p}: Tab never focused "${n}" (saw ${[...seen].join(' | ')})`);
  }
});
await check('keyboard: Escape closes modal (form and confirm)', async () => {
  await go('/transactions');
  await rows().first().waitFor({ timeout: T });
  await addTx().click();
  await dialog().waitFor({ timeout: T });
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached', timeout: T });
  await rows().first().getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog().waitFor({ timeout: T });
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached', timeout: T });
});
await check('keyboard: focus returns to trigger after modal closes', async () => {
  await addTx().focus();
  await page.keyboard.press('Enter');
  await dialog().waitFor({ timeout: T });
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached', timeout: T });
  eq(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Add transaction');
});

// ---------- Mobile ----------
const mctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const mpage = await mctx.newPage();
watch(mpage, 'mobile');
await check('mobile 375x812: nav links visible, no horizontal scroll on every page', async () => {
  for (const p of ['/', '/transactions', '/categories', '/budgets']) {
    await mpage.goto(SEEDED + p);
    await mpage.waitForLoadState('networkidle');
    for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      const l = mpage.getByTestId('nav').getByRole('link', { name: n, exact: true });
      await l.waitFor({ state: 'visible', timeout: T });
      const box = await l.boundingBox();
      assert(box && box.x >= 0 && box.x + box.width <= 376, `${p}: link ${n} outside viewport (${JSON.stringify(box)})`);
    }
    const sw = await mpage.evaluate(() => document.documentElement.scrollWidth);
    assert(sw <= 375, `${p}: scrollWidth ${sw} > 375`);
  }
});
await check('mobile: modal form usable (Save reachable, validation shown, no overflow)', async () => {
  await mpage.goto(SEEDED + '/transactions');
  await mpage.getByRole('button', { name: 'Add transaction', exact: true }).click();
  const save = mpage.getByRole('dialog').getByRole('button', { name: 'Save', exact: true });
  await save.scrollIntoViewIfNeeded();
  await save.click();
  await mpage.getByTestId('form-error').first().waitFor({ timeout: T });
  assert((await mpage.evaluate(() => document.documentElement.scrollWidth)) <= 375, 'modal overflow');
});
await mctx.close();

// ---------- Empty DB ----------
const ectx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const epage = await ectx.newPage();
watch(epage, 'empty');
await check('empty DB: every page shows empty-state', async () => {
  for (const p of ['/', '/transactions', '/categories', '/budgets']) {
    await epage.goto(EMPTY + p);
    await epage.getByTestId('empty-state').first().waitFor({ timeout: T }).catch(() => { throw new Error(`${p}: no empty-state`); });
  }
});
await ectx.close();

await check('console: no errors/pageerrors during run', async () => {
  assert(consoleErrors.length === 0, consoleErrors.slice(0, 5).join('\n'));
});

await browser.close();
const failed = results.filter((r) => !r[0]).length;
console.log(`\n${results.length - failed}/${results.length} checks passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
