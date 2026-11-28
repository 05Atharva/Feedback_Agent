#!/usr/bin/env node
// Ledgerly acceptance script (Playwright). Drives the real, built app like a spec-driven acceptance test.
// Usage: node runs/poc-a/run-1/qa/acceptance.mjs <seededBaseUrl> [emptyBaseUrl]
//   seededBaseUrl : server running on a DB created with `npm run seed` (mutated by this script; reseed to rerun)
//   emptyBaseUrl  : server on an empty DB (optional; empty-state checks are skipped without it)
// Exit code is non-zero when any check fails. Screenshots go to ./screenshots next to this file.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, '../../../../tools/package.json'));
const { chromium } = require('playwright');

const BASE = (process.argv[2] ?? '').replace(/\/$/, '');
const EMPTY = (process.argv[3] ?? '').replace(/\/$/, '');
if (!BASE) {
  console.error('Usage: node acceptance.mjs <seededBaseUrl> [emptyBaseUrl]');
  process.exit(2);
}
const SHOTS = resolve(here, 'screenshots');
mkdirSync(SHOTS, { recursive: true });

const results = [];
const consoleErrors = [];
let currentFlow = '';
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (e) {
    const msg = String(e.message ?? e).split('\n').slice(0, 4).join(' | ');
    results.push({ name, ok: false, msg });
    console.log(`FAIL  ${name}\n      ${msg}`);
    const active = currentFlow === 'mobile' ? mp : currentFlow === 'desktop' ? page : null;
    if (active) {
      try {
        await active.screenshot({ path: resolve(SHOTS, 'FAIL-' + name.replace(/\W+/g, '_').slice(0, 50) + '.png') });
        // leave no dialog or open menu behind so one failure does not cascade into later checks
        for (let i = 0; i < 2; i++) {
          await active.keyboard.press('Escape');
          await active.waitForTimeout(250);
        }
      } catch {}
    }
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
const fmt = (c) => (c < 0 ? '-' : '') + new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Math.abs(c) / 100);
const api = async (base, path, init) => {
  const r = await fetch(base + '/api' + path, init);
  const text = await r.text();
  return { status: r.status, body: text ? (r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) : null, headers: r.headers };
};
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const curMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
const prevMonth = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
const today = `${curMonth}-${pad(now.getDate())}`;

const browser = await chromium.launch();

async function newPage(mobile = false, base = BASE) {
  const ctx = await browser.newContext(
    mobile
      ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true }
      : { viewport: { width: 1440, height: 900 }, acceptDownloads: true },
  );
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`[${currentFlow}] ${m.type()}: ${m.text()} @ ${page.url()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`[${currentFlow}] pageerror: ${e} @ ${page.url()}`));
  page.on('requestfailed', (r) => consoleErrors.push(`[${currentFlow}] requestfailed: ${r.method()} ${r.url()} ${r.failure()?.errorText}`));
  page.setDefaultTimeout(6000);
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  return page;
}
const shot = (page, name) => page.screenshot({ path: resolve(SHOTS, name + '.png'), fullPage: true });
const toastText = async (page) => {
  const t = page.getByTestId('toast').first();
  await t.waitFor();
  return (await page.getByTestId('toast').allTextContents()).join(' ');
};

// ---------------------------------------------------------------- desktop
currentFlow = 'desktop';
const page = await newPage();
let mp;

await check('nav: container + 4 links by accessible name, routing', async () => {
  const nav = page.getByTestId('nav');
  assert(await nav.isVisible(), 'nav not visible on desktop');
  for (const [name, path] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']]) {
    await page.getByRole('link', { name }).click();
    await page.waitForURL((u) => u.pathname === path);
  }
});

await check('deep-link reload on /budgets and /transactions renders the page', async () => {
  for (const [path, heading] of [['/budgets', 'Budgets'], ['/transactions', 'Transactions'], ['/categories', 'Categories']]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    assert(new URL(page.url()).pathname === path, 'path changed after reload: ' + page.url());
    await page.getByRole('heading', { name: heading, level: 1 }).waitFor();
  }
  const r = await fetch(BASE + '/api/nope');
  assert(r.status === 404 && (await r.json()).error.code === 'NOT_FOUND', 'unknown /api not JSON 404');
});

await check('dashboard cards are $-formatted and match /api/summary', async () => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const s = (await api(BASE, `/summary?month=${curMonth}`)).body;
  assert((await page.getByTestId('month-select').inputValue()) === curMonth, 'month select default is not current month');
  const inc = (await page.getByTestId('summary-income').innerText()).trim();
  const exp = (await page.getByTestId('summary-expense').innerText()).trim();
  const net = (await page.getByTestId('summary-net').innerText()).trim();
  assert(inc === fmt(s.incomeCents), `income "${inc}" != ${fmt(s.incomeCents)}`);
  assert(exp === fmt(s.expenseCents), `expense "${exp}" != ${fmt(s.expenseCents)}`);
  assert(net === fmt(s.netCents), `net "${net}" != ${fmt(s.netCents)}`);
  assert(/^\$[\d,]+\.\d{2}$/.test(inc), 'income not $1,234.50 style: ' + inc);
});

await check('dashboard: chart, legend, budget progress, trend visible', async () => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const s = (await api(BASE, `/summary?month=${curMonth}`)).body;
  const body = await page.locator('main').innerText();
  for (const c of s.byCategory.slice(0, 3)) assert(body.includes(c.name), 'category missing from dashboard: ' + c.name);
  assert((await page.locator('main svg.recharts-surface, main canvas').count()) >= 2, 'expected >= 2 charts (category + trend)');
  assert((await page.locator('main [role="progressbar"]').count()) >= s.budgets.length, 'progress bars fewer than budgets');
  await shot(page, 'desktop-dashboard');
});

await check('dashboard: month selector changes the data', async () => {
  const s = (await api(BASE, `/summary?month=${prevMonth}`)).body;
  const before = await page.getByTestId('summary-expense').innerText();
  await page.getByTestId('month-select').fill(prevMonth);
  await page.waitForFunction((b) => document.querySelector('[data-testid="summary-expense"]')?.textContent?.trim() !== b, before.trim());
  await page.waitForTimeout(300);
  const exp = (await page.getByTestId('summary-expense').innerText()).trim();
  assert(exp === fmt(s.expenseCents), `prev-month expense "${exp}" != ${fmt(s.expenseCents)}`);
  await page.getByTestId('month-select').fill(curMonth);
  await page.waitForTimeout(500);
});

await check('dashboard: month far in the past (no data) shows empty state, no crash', async () => {
  await page.getByTestId('month-select').fill('2001-01');
  await page.waitForTimeout(700);
  assert((await page.getByTestId('summary-income').innerText()).trim() === '$0.00', 'income not $0.00');
  assert((await page.getByTestId('empty-state').count()) >= 1, 'no empty-state for empty month');
  await page.getByTestId('month-select').fill(curMonth);
});

// ---- transactions CRUD
const TX = 'QA acceptance tx';
const findTx = async (desc) => (await api(BASE, `/transactions?q=${encodeURIComponent(desc)}&pageSize=100`)).body.data;

await check('transactions: create via modal -> toast, row appears, API has it', async () => {
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  await dlg.getByLabel('Type').selectOption('expense');
  await dlg.getByLabel('Amount').fill('12.50');
  const cat = dlg.getByLabel('Category');
  await cat.selectOption({ index: 1 });
  await dlg.getByLabel('Date').fill(today);
  await dlg.getByLabel('Description').fill(TX);
  await dlg.getByLabel('Notes').fill('note, with "quotes"');
  await dlg.getByRole('button', { name: 'Save' }).click();
  const t = await toastText(page);
  assert(/transaction/i.test(t) && /(added|created|saved)/i.test(t), 'toast text unexpected: ' + t);
  await dlg.waitFor({ state: 'hidden' });
  await page.getByTestId('search-input').fill(TX);
  await page.getByTestId('transaction-row').filter({ hasText: TX }).first().waitFor();
  const rows = await findTx(TX);
  assert(rows.length === 1 && rows[0].amountCents === 1250 && rows[0].type === 'expense' && rows[0].date === today, 'API record mismatch ' + JSON.stringify(rows));
});

await check('transactions: edit via modal pre-filled -> toast, API updated', async () => {
  const row = page.getByTestId('transaction-row').filter({ hasText: TX }).first();
  await row.getByRole('button', { name: 'Edit' }).click();
  const dlg = page.getByRole('dialog');
  assert((await dlg.getByLabel('Amount').inputValue()).replace(/[^\d.]/g, '') === '12.50', 'amount not pre-filled as 12.50: ' + (await dlg.getByLabel('Amount').inputValue()));
  assert((await dlg.getByLabel('Description').inputValue()) === TX, 'description not pre-filled');
  await dlg.getByLabel('Amount').fill('20');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await toastText(page);
  await dlg.waitFor({ state: 'hidden' });
  await page.getByTestId('transaction-row').filter({ hasText: '$20.00' }).first().waitFor();
  const rows = await findTx(TX);
  assert(rows[0].amountCents === 2000, 'API amount not updated: ' + rows[0].amountCents);
});

await check('transactions: client validation (empty submit, 12.505, abc) shows form-error next to fields', async () => {
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Description').fill('');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(200);
  const n = await dlg.getByTestId('form-error').count();
  assert(n >= 3, `expected >=3 form-error on empty submit, got ${n}`);
  // errors must be inside the dialog and associated with a field
  const described = await dlg.locator('[aria-invalid="true"][aria-describedby]').count();
  assert(described >= 3, 'invalid fields not aria-describedby linked: ' + described);
  for (const bad of ['12.505', 'abc', '0', '-5']) {
    await dlg.getByLabel('Amount').fill(bad);
    await dlg.getByRole('button', { name: 'Save' }).click();
    await page.waitForTimeout(150);
    const amountErr = await dlg.getByLabel('Amount').evaluate((el) => [...(el.getAttribute('aria-describedby') ?? '').split(' ')].map((id) => document.getElementById(id)).find((n) => n?.dataset.testid === 'form-error')?.textContent ?? '');
    assert(amountErr.length > 0, `amount "${bad}" not rejected inline (no form-error linked to Amount)`);
    assert(await dlg.isVisible(), 'dialog closed on invalid amount ' + bad);
  }
  const before = (await api(BASE, '/transactions?pageSize=1')).body.total;
  assert(before === (await api(BASE, '/transactions?pageSize=1')).body.total, 'sanity');
  await shot(page, 'desktop-tx-validation');
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'hidden' });
});

await check('transactions: category dropdown only offers categories of the selected type', async () => {
  const cats = (await api(BASE, '/categories')).body;
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const dlg = page.getByRole('dialog');
  for (const type of ['income', 'expense']) {
    await dlg.getByLabel('Type').selectOption(type);
    const opts = (await dlg.getByLabel('Category').locator('option').allTextContents()).map((s) => s.trim()).filter(Boolean);
    const names = opts.filter((o) => cats.some((c) => c.name === o));
    const expected = cats.filter((c) => c.type === type).map((c) => c.name).sort();
    assert(JSON.stringify([...names].sort()) === JSON.stringify(expected), `${type}: options ${names} != ${expected}`);
  }
  await page.keyboard.press('Escape');
});

await check('transactions: server rejection of mismatched data is surfaced (unknown category via API race)', async () => {
  // Create a throwaway category, open the form, select it, delete via API, submit -> user must see an error.
  const c = (await api(BASE, '/categories', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'QA Race', type: 'expense', color: '#123456' }) })).body;
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Type').selectOption('expense');
  await dlg.getByLabel('Category').selectOption({ label: 'QA Race' });
  await api(BASE, `/categories/${c.id}`, { method: 'DELETE' });
  await dlg.getByLabel('Amount').fill('1');
  await dlg.getByLabel('Date').fill(today);
  await dlg.getByLabel('Description').fill('QA race');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(600);
  const visible = (await page.getByTestId('toast').count()) + (await dlg.getByTestId('form-error').count()) + (await dlg.getByRole('alert').count());
  assert(visible > 0, 'no visible error after server 400');
  assert(await dlg.isVisible(), 'dialog closed despite failure');
  await page.keyboard.press('Escape');
});

await check('transactions: delete asks for confirmation (Cancel keeps, Confirm removes) -> toast, API 404', async () => {
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await page.getByTestId('search-input').fill(TX);
  const row = page.getByTestId('transaction-row').filter({ hasText: TX }).first();
  await row.waitFor();
  const id = (await findTx(TX))[0].id;
  await row.getByRole('button', { name: 'Delete' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await dlg.waitFor({ state: 'hidden' });
  assert((await api(BASE, `/transactions/${id}`)).status === 200, 'Cancel deleted the record');
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  const t = await toastText(page);
  assert(/delet/i.test(t), 'toast: ' + t);
  await page.getByTestId('transaction-row').filter({ hasText: TX }).first().waitFor({ state: 'detached' });
  assert((await api(BASE, `/transactions/${id}`)).status === 404, 'API still has the record');
});

await check('transactions: search, type filter, pagination next/prev', async () => {
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  const all = (await api(BASE, '/transactions?pageSize=1')).body.total;
  assert((await page.getByTestId('transaction-row').count()) === 20, 'first page should show 20 rows');
  assert(await page.getByTestId('pagination-prev').isDisabled(), 'prev should be disabled on page 1');
  const p2 = (await api(BASE, '/transactions?page=2&pageSize=20')).body.data;
  await page.getByTestId('pagination-next').click();
  await page.getByText(/Page 2 of/).waitFor();
  const firstDesc = await page.getByTestId('transaction-row').first().innerText();
  assert(firstDesc.includes(p2[0].description), 'page 2 first row mismatch');
  await page.getByTestId('pagination-prev').click();
  await page.getByText(/Page 1 of/).waitFor();
  // type filter
  await page.getByTestId('filter-type').selectOption('income');
  await page.waitForTimeout(500);
  const inc = (await api(BASE, '/transactions?type=income&pageSize=100')).body;
  const rows = await page.getByTestId('transaction-row').count();
  assert(rows === Math.min(20, inc.total), `income rows ${rows} != ${Math.min(20, inc.total)}`);
  assert((await page.getByTestId('transaction-row').evaluateAll((e) => e.every((r) => r.dataset.type === 'income'))), 'non-income row visible');
  await page.getByTestId('filter-type').selectOption('');
  // search (case-insensitive substring)
  const sample = (await api(BASE, '/transactions?pageSize=1')).body.data[0].description;
  const needle = sample.slice(0, 4).toUpperCase();
  await page.getByTestId('search-input').fill(needle);
  await page.waitForTimeout(700);
  const expected = (await api(BASE, `/transactions?q=${encodeURIComponent(needle)}&pageSize=100`)).body.total;
  const shown = await page.getByTestId('pagination-total').innerText();
  assert(Number(shown) === expected, `search total ${shown} != ${expected}`);
  await page.getByTestId('search-input').fill('zzzz-no-match-zzzz');
  await page.waitForTimeout(700);
  assert((await page.getByTestId('empty-state').count()) === 1, 'no empty-state for no search results');
  assert(all > 20, 'seed should have > 20 transactions');
});

await check('transactions: Export CSV downloads CSV with header and respects filters', async () => {
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await page.getByTestId('filter-type').selectOption('income');
  await page.waitForTimeout(500);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const d = await dl;
  const path = await d.path();
  const text = (await import('node:fs')).readFileSync(path, 'utf8');
  const lines = text.split('\r\n').filter(Boolean);
  assert(lines[0] === 'id,date,type,category,description,amount,notes', 'header: ' + lines[0]);
  const inc = (await api(BASE, '/transactions?type=income&pageSize=100')).body.total;
  assert(lines.length - 1 === inc, `csv rows ${lines.length - 1} != income total ${inc}`);
  assert(lines.slice(1).every((l) => l.split(',')[2] === 'income'), 'non-income row in filtered export');
  assert(/^\d+\.\d{2}$/.test(lines[1].split(',').at(-2) ?? ''), 'amount not decimal: ' + lines[1]);
});

// ---- categories
const CAT = 'QA Cat';
await check('categories: create -> toast, row with swatch, API has lower-case color', async () => {
  await page.goto(BASE + '/categories', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Add category' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name').fill(CAT);
  await dlg.getByLabel('Type').selectOption('expense');
  await dlg.getByLabel('Color').fill('#ab12cd');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await toastText(page);
  await page.getByTestId('category-row').filter({ hasText: CAT }).waitFor();
  const c = (await api(BASE, '/categories?type=expense')).body.find((x) => x.name === CAT);
  assert(c && c.color === '#ab12cd', 'API category: ' + JSON.stringify(c));
});

await check('categories: getByLabel(Type) is unambiguous on the Categories page form', async () => {
  await page.getByRole('button', { name: 'Add category' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Type').waitFor();
  await page.keyboard.press('Escape');
  // Page-scoped (what a naive acceptance test does): must not hit the filter control
  await page.getByRole('button', { name: 'Add category' }).click();
  const n = await page.getByLabel('Type').count();
  assert(n === 1, `page.getByLabel('Type') matches ${n} elements while the dialog is open`);
  await page.keyboard.press('Escape');
});

await check('categories: validation (empty name) and duplicate -> visible error', async () => {
  await page.getByRole('button', { name: 'Add category' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Save' }).click();
  assert((await dlg.getByTestId('form-error').count()) >= 1, 'no form-error for empty name');
  await dlg.getByLabel('Name').fill(CAT.toLowerCase());
  await dlg.getByLabel('Type').selectOption('expense');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(500);
  const t = (await page.getByTestId('toast').allTextContents()).join(' ') + (await dlg.innerText());
  assert(/already exists/i.test(t), 'no duplicate message shown: ' + t.slice(0, 200));
  await page.keyboard.press('Escape');
});

await check('categories: edit has type disabled; rename -> toast + API', async () => {
  const row = page.getByTestId('category-row').filter({ hasText: CAT });
  await row.getByRole('button', { name: 'Edit' }).click();
  const dlg = page.getByRole('dialog');
  assert(await dlg.getByLabel('Type').isDisabled(), 'type select not disabled on edit');
  await dlg.getByLabel('Name').fill(CAT + ' 2');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await toastText(page);
  await page.getByTestId('category-row').filter({ hasText: CAT + ' 2' }).waitFor();
  assert((await api(BASE, '/categories')).body.some((c) => c.name === CAT + ' 2'), 'API not renamed');
});

await check('categories: type filter works', async () => {
  const exp = (await api(BASE, '/categories?type=income')).body.length;
  await page.getByRole('button', { name: 'Income', exact: true }).click();
  await page.waitForTimeout(300);
  assert((await page.getByTestId('category-row').count()) === exp, 'income filter row count mismatch');
  await page.getByRole('button', { name: 'All', exact: true }).click();
});

await check('categories: delete unused (confirm) and delete in-use shows server CATEGORY_IN_USE message', async () => {
  const row = page.getByTestId('category-row').filter({ hasText: CAT + ' 2' });
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await toastText(page);
  await row.waitFor({ state: 'detached' });
  assert(!(await api(BASE, '/categories')).body.some((c) => c.name === CAT + ' 2'), 'unused category still in API');
  // in use
  const used = (await api(BASE, '/transactions?pageSize=1')).body.data[0];
  const uc = (await api(BASE, `/categories/${used.categoryId}`)).body;
  const del = await api(BASE, `/categories/${used.categoryId}`, { method: 'DELETE' }).catch(() => null);
  assert(del?.status === 409, 'precondition: server should refuse');
  await page.goto(BASE + '/categories', { waitUntil: 'networkidle' });
  const r2 = page.getByTestId('category-row').filter({ hasText: uc.name }).first();
  await r2.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  const t = await toastText(page);
  assert(/can't be deleted|cannot be deleted|used by/i.test(t) && /transaction/i.test(t), 'toast does not show server message: ' + t);
  await shot(page, 'desktop-category-in-use');
});

// ---- budgets
await check('budgets: list shows current-month budgets matching API; over-budget style visible', async () => {
  await page.goto(BASE + '/budgets', { waitUntil: 'networkidle' });
  assert((await page.getByTestId('month-select').inputValue()) === curMonth, 'default month');
  const b = (await api(BASE, `/budgets?month=${curMonth}`)).body;
  assert((await page.getByTestId('budget-row').count()) === b.length, `rows ${await page.getByTestId('budget-row').count()} != ${b.length}`);
  const over = b.find((x) => x.percentUsed > 100);
  assert(over, 'seed has no over-budget budget');
  const row = page.getByTestId('budget-row').filter({ hasText: over.categoryName });
  const txt = await row.innerText();
  assert(txt.includes(fmt(over.limitCents)) && txt.includes(fmt(over.spentCents)), 'limit/spent not shown: ' + txt);
  assert(/over/i.test(txt), 'over-budget not labelled in text: ' + txt);
  const bar = row.locator('[role="progressbar"]').first();
  const cls = (await bar.innerHTML()) + (await bar.getAttribute('class'));
  const normal = b.find((x) => x.percentUsed < 80);
  let differs = true;
  if (normal) {
    const nrow = page.getByTestId('budget-row').filter({ hasText: normal.categoryName });
    const nbar = nrow.locator('[role="progressbar"]').first();
    differs = cls !== (await nbar.innerHTML()) + (await nbar.getAttribute('class'));
  }
  assert(differs, 'over-budget bar styled identically to a normal one');
  await shot(page, 'desktop-budgets');
});

await check('budgets: create -> toast, row; edit limit; duplicate not offered; delete with confirmation', async () => {
  const budgets = (await api(BASE, `/budgets?month=${curMonth}`)).body;
  const cats = (await api(BASE, '/categories?type=expense')).body;
  const free = cats.find((c) => !budgets.some((b) => b.categoryId === c.id));
  assert(free, 'no free expense category (seed should leave one)');
  await page.getByRole('button', { name: 'Add budget' }).click();
  const dlg = page.getByRole('dialog');
  const opts = await dlg.getByLabel('Category').locator('option').allTextContents();
  assert(!opts.some((o) => budgets.some((b) => b.categoryName === o.trim())), 'already-budgeted category offered');
  await dlg.getByRole('button', { name: 'Save' }).click();
  assert((await dlg.getByTestId('form-error').count()) >= 2, 'empty budget submit should show 2 form-errors');
  await dlg.getByLabel('Category').selectOption({ label: free.name });
  await dlg.getByLabel('Limit').fill('abc');
  await dlg.getByRole('button', { name: 'Save' }).click();
  assert((await dlg.getByTestId('form-error').count()) >= 1, 'abc limit not rejected');
  await dlg.getByLabel('Limit').fill('150.25');
  await dlg.getByRole('button', { name: 'Save' }).click();
  await toastText(page);
  const row = page.getByTestId('budget-row').filter({ hasText: free.name });
  await row.waitFor();
  assert((await row.innerText()).includes('$150.25'), 'limit not shown');
  const id = (await api(BASE, `/budgets?month=${curMonth}`)).body.find((b) => b.categoryId === free.id).id;
  // edit
  await row.getByRole('button', { name: 'Edit' }).click();
  const ed = page.getByRole('dialog');
  await ed.getByLabel('Limit').fill('99.99');
  await ed.getByRole('button', { name: 'Save' }).click();
  await toastText(page);
  await page.getByTestId('budget-row').filter({ hasText: '$99.99' }).waitFor();
  assert((await api(BASE, `/budgets?month=${curMonth}`)).body.find((b) => b.id === id).limitCents === 9999, 'API limit not updated');
  // delete
  await page.getByTestId('budget-row').filter({ hasText: free.name }).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await toastText(page);
  await page.getByTestId('budget-row').filter({ hasText: free.name }).waitFor({ state: 'detached' });
  assert(!(await api(BASE, `/budgets?month=${curMonth}`)).body.some((b) => b.id === id), 'budget still in API');
});

await check('budgets: month selector changes the list', async () => {
  const exp = (await api(BASE, `/budgets?month=${prevMonth}`)).body.length;
  await page.getByTestId('month-select').fill(prevMonth);
  await page.waitForTimeout(700);
  assert((await page.getByTestId('budget-row').count()) === exp, 'row count for prev month');
  if (exp === 0) assert((await page.getByTestId('empty-state').count()) >= 1, 'no empty-state for month with no budgets');
});

await check('keyboard: Tab reaches nav links and page buttons; Esc closes modal; focus returns', async () => {
  await page.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const d = await page.evaluate(() => {
      const e = document.activeElement;
      return e ? (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) : '';
    });
    seen.add(d);
  }
  for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets', 'Export CSV', 'Add transaction']) assert([...seen].some((s) => s.includes(n)), `Tab never focused "${n}"; saw ${[...seen].join(' / ')}`);
  await page.getByRole('button', { name: 'Add transaction' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  const inDialog = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  assert(inDialog, 'focus not moved into dialog');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const back = await page.evaluate(() => (document.activeElement?.textContent ?? '').includes('Add transaction'));
  assert(back, 'focus not restored to opener');
  // Esc closes confirm dialog too
  await page.getByTestId('transaction-row').first().getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
});

await check('a11y: every visible form control in the transaction modal has a label; no unlabeled buttons on pages', async () => {
  for (const path of ['/', '/transactions', '/categories', '/budgets']) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const bad = await page.evaluate(() => {
      const out = [];
      for (const b of document.querySelectorAll('button,a[role=button],a[href]')) {
        const name = (b.getAttribute('aria-label') || b.textContent || '').trim();
        if (!name) out.push(b.outerHTML.slice(0, 80));
      }
      for (const i of document.querySelectorAll('input,select,textarea')) {
        if (i.type === 'hidden') continue;
        if (!i.labels?.length && !i.getAttribute('aria-label')) out.push(i.outerHTML.slice(0, 80));
      }
      return out;
    });
    assert(bad.length === 0, `${path}: unlabeled controls ${bad.join(' ; ')}`);
  }
});

await check('unknown route shows a not-found page inside the app (no blank screen)', async () => {
  await page.goto(BASE + '/definitely-not-a-page', { waitUntil: 'networkidle' });
  assert((await page.locator('main').innerText()).trim().length > 0, 'blank main');
});

// ---------------------------------------------------------------- empty DB
if (EMPTY) {
  currentFlow = 'empty';
  const ep = await newPage(false, EMPTY);
  await check('empty DB: empty-state on dashboard, transactions, categories, budgets; $0.00 cards', async () => {
    assert((await ep.getByTestId('empty-state').count()) >= 1, 'dashboard has no empty-state');
    assert((await ep.getByTestId('summary-income').innerText()).trim() === '$0.00', 'income not $0.00');
    assert((await ep.getByTestId('summary-net').innerText()).trim() === '$0.00', 'net not $0.00');
    await shot(ep, 'empty-dashboard');
    for (const p of ['/transactions', '/categories', '/budgets']) {
      await ep.goto(EMPTY + p, { waitUntil: 'networkidle' });
      assert((await ep.getByTestId('empty-state').count()) >= 1, `${p} has no empty-state`);
      await shot(ep, 'empty' + p.replace('/', '-'));
    }
  });
  await check('empty DB: Add budget with no expense categories gives guidance, not a broken form', async () => {
    await ep.goto(EMPTY + '/budgets', { waitUntil: 'networkidle' });
    const btn = ep.getByRole('button', { name: 'Add budget' });
    if (await btn.isEnabled()) {
      await btn.click();
      const t = await ep.getByRole('dialog').innerText();
      assert(/category/i.test(t), 'dialog has no category guidance');
      await ep.keyboard.press('Escape');
    }
  });
  await check('empty DB: first-run flow (category -> transaction) works end to end', async () => {
    await ep.goto(EMPTY + '/categories', { waitUntil: 'networkidle' });
    await ep.getByRole('button', { name: 'Add category' }).click();
    await ep.getByRole('dialog').getByLabel('Name').fill('Groceries');
    await ep.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await ep.getByTestId('category-row').first().waitFor();
    await ep.getByRole('link', { name: 'Transactions' }).click();
    await ep.getByRole('button', { name: 'Add transaction' }).click();
    const d = ep.getByRole('dialog');
    await d.getByLabel('Amount').fill('1,234.50');
    await d.getByLabel('Category').selectOption({ label: 'Groceries' });
    await d.getByLabel('Date').fill(today);
    await d.getByLabel('Description').fill('First');
    await d.getByRole('button', { name: 'Save' }).click();
    await ep.getByTestId('transaction-row').first().waitFor();
    const r = await api(EMPTY, '/transactions');
    assert(r.body.total === 1 && r.body.data[0].amountCents === 123450, 'amount with thousands separator: ' + JSON.stringify(r.body.data));
  });
  await ep.context().close();
}

// ---------------------------------------------------------------- mobile
currentFlow = 'mobile';
mp = await newPage(true);
const overflow = () => mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
await check('mobile: nav hidden behind menu button, opens, links route, closes', async () => {
  assert(!(await mp.getByTestId('nav').isVisible()), 'nav visible without opening menu');
  await mp.getByRole('button', { name: 'Open menu' }).click();
  assert(await mp.getByTestId('nav').isVisible(), 'nav not visible after menu click');
  await mp.getByRole('link', { name: 'Budgets' }).click();
  await mp.waitForURL((u) => u.pathname === '/budgets');
  await mp.getByTestId('nav').waitFor({ state: 'hidden', timeout: 2500 }).catch(() => {});
  await mp.screenshot({ path: resolve(SHOTS, 'mobile-after-nav.png') });
  assert(!(await mp.getByTestId('nav').isVisible()), 'menu did not close after navigating');
});
await check('mobile: no horizontal overflow on any page (375px), also with modal open', async () => {
  for (const p of ['/', '/transactions', '/categories', '/budgets']) {
    await mp.goto(BASE + p, { waitUntil: 'networkidle' });
    await mp.waitForTimeout(400);
    const o = await overflow();
    await shot(mp, 'mobile' + (p === '/' ? '-dashboard' : p.replace('/', '-')));
    assert(o.sw <= 375, `${p}: scrollWidth ${o.sw} > 375`);
  }
  await mp.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await mp.getByRole('button', { name: 'Add transaction' }).click();
  await mp.getByRole('dialog').waitFor();
  await shot(mp, 'mobile-tx-modal');
  assert((await overflow()).sw <= 375, 'overflow with modal open');
  await mp.keyboard.press('Escape');
});
await check('mobile: transactions render one row each and add/edit/delete are reachable', async () => {
  await mp.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  assert((await mp.getByTestId('transaction-row').count()) === 20, 'mobile row count');
  const r = mp.getByTestId('transaction-row').first();
  assert(await r.getByRole('button', { name: 'Edit' }).isVisible() && (await r.getByRole('button', { name: 'Delete' }).isVisible()), 'row actions not visible');
  await mp.getByTestId('pagination-next').scrollIntoViewIfNeeded();
  await mp.getByTestId('pagination-next').click();
  await mp.getByText(/Page 2 of/).waitFor();
});
await check('mobile: create a transaction through the form', async () => {
  await mp.goto(BASE + '/transactions', { waitUntil: 'networkidle' });
  await mp.getByRole('button', { name: 'Add transaction' }).click();
  const d = mp.getByRole('dialog');
  await d.getByLabel('Type').selectOption('income');
  await d.getByLabel('Amount').fill('5');
  await d.getByLabel('Category').selectOption({ index: 1 });
  await d.getByLabel('Date').fill(today);
  await d.getByLabel('Description').fill('QA mobile income');
  await d.getByRole('button', { name: 'Save' }).click();
  await toastText(mp);
  assert((await findTx('QA mobile income')).length === 1, 'not created');
  const id = (await findTx('QA mobile income'))[0].id;
  await api(BASE, `/transactions/${id}`, { method: 'DELETE' });
});

currentFlow = 'summary';
await check('no console errors/warnings or failed requests on any page', async () => {
  const real = consoleErrors.filter((e) => !/status of 40[09]|ERR_ABORTED/.test(e)); // the 400 is the deliberate server-rejection check
  assert(real.length === 0, real.slice(0, 6).join(' || '));
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('FAILED:\n' + failed.map((f) => `- ${f.name}: ${f.msg}`).join('\n'));
  process.exit(1);
}
