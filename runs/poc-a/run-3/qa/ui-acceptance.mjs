#!/usr/bin/env node
// Ledgerly UI acceptance suite (black-box, real Chromium via Playwright).
// Usage (from repo root):  node runs/poc-a/run-3/qa/ui-acceptance.mjs
// Starts its own production servers on ports 4300-4349 with temp DBs and stops them at the end.
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const runDir = resolve(here, '..');
const appDir = join(runDir, 'app');
const serverDir = join(appDir, 'server');
const screensDir = join(runDir, 'screens');
mkdirSync(screensDir, { recursive: true });
const require = createRequire(resolve(here, '../../../../tools/package.json'));
const { chromium } = require('playwright');

const T = 4000; // ms for expectations
const results = [];
const consoleIssues = [];
let curPage = null;
let shotN = 0;

function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50); }
async function check(id, name, fn, opts = {}) {
  try {
    await fn();
    results.push({ id, name, ok: true });
    console.log(`PASS ${id} ${name}`);
  } catch (e) {
    const msg = String(e.message ?? e).split('\n').slice(0, 4).join(' | ');
    results.push({ id, name, ok: false, msg });
    console.log(`FAIL ${id} ${name}\n     ${msg}`);
    if (curPage) {
      try { await curPage.screenshot({ path: join(screensDir, `qa-${String(++shotN).padStart(2, '0')}-${slug(id + '-' + name)}.png`) }); } catch { /* ignore */ }
      if (!opts.keepOpen) { try { await curPage.keyboard.press('Escape'); } catch { /* ignore */ } }
    }
  }
}
function assert(c, m) { if (!c) throw new Error(m); }
function eq(a, b, m = '') { if (a !== b) throw new Error(`${m} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }

// ---------- server management ----------
const procs = [];
async function startServer(port, dbPath) {
  const p = spawn(process.execPath, ['dist/index.js'], { cwd: serverDir, env: { ...process.env, PORT: String(port), DB_PATH: dbPath }, stdio: 'ignore' });
  procs.push(p);
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(`http://localhost:${port}/api/health`); if (r.ok) return p; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}
function stopAll() { for (const p of procs) { try { spawnSync('taskkill', ['/PID', String(p.pid), '/F', '/T'], { stdio: 'ignore' }); } catch { /* */ } try { p.kill(); } catch { /* */ } } }
process.on('exit', stopAll);

const tmp = mkdtempSync(join(tmpdir(), 'ledgerly-qa-'));
const api = (base) => async (path, init) => {
  const r = await fetch(base + path, init);
  const t = await r.text();
  return { status: r.status, body: t ? (r.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t) : null };
};
const money = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const now = new Date();
const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const today = `${curMonth}-${String(now.getDate()).padStart(2, '0')}`;

async function newCtx(browser, mobile, label) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true }
    : { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  ctx.setDefaultTimeout(5000);
  ctx.on('page', (pg) => {
    pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleIssues.push(`[${label}] ${m.type()} @${pg.url()} ${m.text()}`); });
    pg.on('pageerror', (e) => consoleIssues.push(`[${label}] pageerror @${pg.url()} ${e}`));
  });
  return ctx;
}

const dialog = (page) => page.getByRole('dialog');
const toastHas = (page, text) => page.getByTestId('toast').filter({ hasText: text }).first();

// ---------- UI helpers ----------
async function clearToasts(page) { for (const b of await page.getByRole('button', { name: 'Dismiss notification' }).all()) await b.click({ timeout: 1000 }).catch(() => {}); }
async function addCategory(page, { name, type = 'expense', color }) {
  await clearToasts(page);
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Type').selectOption(type);
  if (color) await page.getByLabel('Color').fill(color);
  await page.getByRole('button', { name: 'Save' }).click();
}

async function main() {
  const browser = await chromium.launch();
  try {
    // =====================================================================
    // PHASE A: empty database, desktop
    // =====================================================================
    const portA = 4301;
    const baseA = `http://localhost:${portA}`;
    await startServer(portA, join(tmp, 'empty.db'));
    const A = api(baseA);
    const ctx = await newCtx(browser, false, 'A-desktop');
    const page = await ctx.newPage();
    curPage = page;

    // ---- 1. Nav
    await page.goto(baseA + '/');
    await check('1.1', 'nav testid visible with 4 named links', async () => {
      const nav = page.getByTestId('nav');
      await nav.waitFor({ timeout: T });
      for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
        await nav.getByRole('link', { name: n }).waitFor({ timeout: T });
      }
    });
    for (const [name, path] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']]) {
      await check('1.2', `click link ${name} navigates to ${path}`, async () => {
        await page.getByRole('link', { name }).click();
        await page.waitForURL(baseA + path, { timeout: T });
        await page.getByRole('heading', { level: 1, name: new RegExp(name, 'i') }).first().waitFor({ timeout: T });
        const h = (await page.getByRole('heading', { level: 1 }).first().innerText()).toLowerCase();
        assert(h.includes(name.toLowerCase()), `h1 was "${h}"`);
      });
    }
    for (const [name, path] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']]) {
      await check('1.3', `deep link reload ${path}`, async () => {
        const resp = await page.goto(baseA + path);
        assert(resp.status() === 200, `status ${resp.status()}`);
        await page.reload();
        const h = (await page.getByRole('heading', { level: 1 }).first().innerText({ timeout: T })).toLowerCase();
        assert(h.includes(name.toLowerCase()), `h1 was "${h}"`);
      });
    }
    await check('1.4', 'active nav link has aria-current=page', async () => {
      await page.goto(baseA + '/budgets');
      await page.getByRole('link', { name: 'Budgets' }).waitFor();
      eq(await page.getByRole('link', { name: 'Budgets' }).getAttribute('aria-current'), 'page');
    });
    await check('1.5', 'unknown client route does not blank the page', async () => {
      await page.goto(baseA + '/nope-xyz');
      await page.waitForTimeout(300);
      const txt = (await page.locator('body').innerText()).trim();
      assert(txt.length > 0, 'blank body');
    });

    // ---- 2. Empty states
    for (const path of ['/', '/transactions', '/categories', '/budgets']) {
      await check('2.1', `empty-state visible on ${path}`, async () => {
        await page.goto(baseA + path);
        await page.getByTestId('empty-state').first().waitFor({ timeout: T });
        assert((await page.getByTestId('empty-state').first().innerText()).trim().length > 5, 'empty text');
      });
    }

    // ---- 3. Categories
    await page.goto(baseA + '/categories');
    await check('3.1', 'Add category form has labels Name/Type/Color and Save/Cancel', async () => {
      await page.getByRole('button', { name: 'Add category' }).click();
      await dialog(page).waitFor({ timeout: T });
      await page.getByLabel('Name').waitFor({ timeout: T });
      await page.getByLabel('Type').waitFor({ timeout: T });
      await page.getByLabel('Color').waitFor({ timeout: T });
      await page.getByRole('button', { name: 'Save' }).waitFor();
      await page.getByRole('button', { name: 'Cancel' }).waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await dialog(page).waitFor({ state: 'hidden', timeout: T });
    });
    await check('3.2', 'empty name -> form-error, nothing created', async () => {
      await page.getByRole('button', { name: 'Add category' }).click();
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByTestId('form-error').first().waitFor({ timeout: T });
      eq((await A('/api/categories')).body.length, 0, 'cats');
      await page.keyboard.press('Escape');
    });
    await check('3.3', 'name > 40 chars -> form-error', async () => {
      await page.getByRole('button', { name: 'Add category' }).click();
      await page.getByLabel('Name').fill('x'.repeat(41));
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByTestId('form-error').first().waitFor({ timeout: T });
      eq((await A('/api/categories')).body.length, 0, 'cats');
      await page.keyboard.press('Escape');
    });
    await check('3.4', 'create Groceries (expense) -> toast + category-row', async () => {
      await addCategory(page, { name: 'Groceries', type: 'expense', color: '#22c55e' });
      await toastHas(page, 'Groceries').waitFor({ timeout: T }).catch(async () => { await page.getByTestId('toast').first().waitFor({ timeout: 1000 }); });
      await page.getByTestId('category-row').filter({ hasText: 'Groceries' }).waitFor({ timeout: T });
      const c = (await A('/api/categories')).body;
      eq(c[0].color, '#22c55e', 'color');
      await dialog(page).waitFor({ state: 'hidden', timeout: T });
    });
    await check('3.4a', 'toast after save does not cover the page primary action button', async () => {
      const r = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Add category'); const bb = b.getBoundingClientRect(); const e = document.elementFromPoint(bb.x + bb.width / 2, bb.y + bb.height / 2); return { hit: e === b || b.contains(e), over: e?.closest('[data-testid]')?.getAttribute('data-testid') }; });
      assert(r.hit, 'Add category button is covered by ' + r.over);
    });
    await check('3.4b', 'toast text is non-empty and human readable', async () => {
      const t = await page.getByTestId('toast').first().innerText();
      assert(t.trim().length > 3, `toast "${t}"`);
    });
    await check('3.5', 'duplicate name (case-insensitive) -> visible server error, modal stays', async () => {
      await addCategory(page, { name: 'groceries', type: 'expense' });
      await page.waitForTimeout(600);
      const txt = (await page.locator('body').innerText()).toLowerCase();
      assert(/already|exists|duplicate|conflict|taken/.test(txt), `no visible dup error: ${txt.slice(0, 200)}`);
      await page.getByRole('button', { name: 'Cancel' }).click();
    });
    await check('3.5b', 'same name allowed in other type (income Groceries)', async () => {
      await addCategory(page, { name: 'Groceries', type: 'income' });
      await dialog(page).waitFor({ state: 'hidden', timeout: T });
      eq(await page.getByTestId('category-row').filter({ hasText: 'Groceries' }).count(), 2);
      const inc = (await A('/api/categories?type=income')).body.find((c) => c.name === 'Groceries');
      await A(`/api/categories/${inc.id}`, { method: 'DELETE' });
      await page.reload();
    });
    await check('3.6', 'create Salary income, Rent expense, Fun expense', async () => {
      await addCategory(page, { name: 'Salary', type: 'income', color: '#3b82f6' });
      await page.getByTestId('category-row').filter({ hasText: 'Salary' }).waitFor({ timeout: T });
      await addCategory(page, { name: 'Rent', type: 'expense', color: '#ef4444' });
      await page.getByTestId('category-row').filter({ hasText: 'Rent' }).waitFor({ timeout: T });
      await addCategory(page, { name: 'Fun', type: 'expense', color: '#a855f7' });
      await page.getByTestId('category-row').filter({ hasText: 'Fun' }).waitFor({ timeout: T });
      eq((await A('/api/categories')).body.length, 4);
    });
    await check('3.7', 'categories grouped by type with headings Expense/Income', async () => {
      const t = await page.locator('main').innerText();
      assert(/expense categories/i.test(t) && /income categories/i.test(t), 'group headings');
    });
    await check('3.8', 'Edit: Type disabled, rename + Save -> toast and row updates', async () => {
      const row = page.getByTestId('category-row').filter({ hasText: 'Fun' });
      await row.getByRole('button', { name: 'Edit' }).click();
      await dialog(page).waitFor({ timeout: T });
      assert(await page.getByLabel('Type').isDisabled(), 'Type not disabled');
      eq(await page.getByLabel('Name').inputValue(), 'Fun', 'prefill');
      await page.getByLabel('Name').fill('Fun Stuff');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByTestId('category-row').filter({ hasText: 'Fun Stuff' }).waitFor({ timeout: T });
      await toastHas(page, '').waitFor({ timeout: T });
    });
    await check('3.9', 'delete unused category via row Delete -> dialog -> Confirm', async () => {
      const row = page.getByTestId('category-row').filter({ hasText: 'Fun Stuff' });
      await row.getByRole('button', { name: 'Delete' }).click();
      await dialog(page).waitFor({ timeout: T });
      await page.getByRole('button', { name: 'Confirm' }).click();
      await page.getByTestId('category-row').filter({ hasText: 'Fun Stuff' }).waitFor({ state: 'detached', timeout: T });
      await page.getByTestId('toast').first().waitFor({ timeout: T });
    });
    await check('3.9b', 'delete dialog Cancel keeps the row', async () => {
      const row = page.getByTestId('category-row').filter({ hasText: 'Rent' });
      await row.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await dialog(page).waitFor({ state: 'hidden', timeout: T });
      eq(await row.count(), 1);
    });

    // ---- 4. Transactions (empty db with categories)
    await page.goto(baseA + '/transactions');
    const catsA = (await A('/api/categories')).body;
    const catId = (n) => catsA.find((c) => c.name === n).id;
    await check('4.1', 'Add transaction form labels Type/Amount/Category/Date/Description/Notes (unscoped getByLabel)', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await dialog(page).waitFor({ timeout: T });
      const coll = [];
      for (const l of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
        const n = await page.getByLabel(l).count();
        assert(n >= 1, `no control for ${l}`);
        if (n > 1) coll.push(`getByLabel('${l}') matches ${n}`);
      }
      if (coll.length) throw new Error('strict-mode collisions with page filter labels: ' + coll.join('; '));
      for (const l of []) {
        const n = 0;
        if (n > 1) throw new Error(`getByLabel('${l}') matches ${n} elements (strict-mode violation for an external suite; page filter labels collide with form labels)`);
      }
    }, { keepOpen: true });
    await check('4.1b', 'form labels reachable when scoped to the dialog', async () => {
      const d = dialog(page);
      for (const l of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) await d.getByLabel(l, { exact: true }).waitFor({ timeout: T });
    });
    const D = () => dialog(page);
    await check('4.2', 'Category options follow type (expense then income)', async () => {
      await D().getByLabel('Type', { exact: true }).selectOption('expense');
      let opts = await D().getByLabel('Category', { exact: true }).locator('option').allInnerTexts();
      assert(opts.includes('Groceries') && opts.includes('Rent') && !opts.includes('Salary'), `expense opts ${opts}`);
      await D().getByLabel('Type', { exact: true }).selectOption('income');
      opts = await D().getByLabel('Category', { exact: true }).locator('option').allInnerTexts();
      assert(opts.includes('Salary') && !opts.includes('Groceries') && !opts.includes('Rent'), `income opts ${opts}`);
      await D().getByLabel('Type', { exact: true }).selectOption('expense');
    });
    const bad = [
      ['0', 'amount 0'], ['-1', 'amount -1'], ['abc', 'amount abc'], ['1.234', 'amount 3 decimals'], ['', 'amount blank'],
    ];
    for (const [val, label] of bad) {
      await check('4.3', `invalid ${label} -> form-error, no request saved`, async () => {
        await D().getByLabel('Type', { exact: true }).selectOption('expense');
        await D().getByLabel('Category', { exact: true }).selectOption({ label: 'Groceries' });
        await D().getByLabel('Amount', { exact: true }).fill(val);
        await D().getByLabel('Description', { exact: true }).fill('Bad amount');
        await D().getByRole('button', { name: 'Save' }).click();
        await D().getByTestId('form-error').first().waitFor({ timeout: T });
        eq((await A('/api/transactions')).body.total, 0, 'total');
      });
    }
    await check('4.4', 'blank description -> form-error', async () => {
      await D().getByLabel('Amount', { exact: true }).fill('5');
      await D().getByLabel('Description', { exact: true }).fill('   ');
      await D().getByRole('button', { name: 'Save' }).click();
      await D().getByTestId('form-error').first().waitFor({ timeout: T });
      eq((await A('/api/transactions')).body.total, 0);
    });
    await check('4.5', 'description > 120 chars -> form-error', async () => {
      await D().getByLabel('Description', { exact: true }).fill('d'.repeat(121));
      await D().getByRole('button', { name: 'Save' }).click();
      await D().getByTestId('form-error').first().waitFor({ timeout: T });
      eq((await A('/api/transactions')).body.total, 0);
    });
    await check('4.5b', 'field-level errors clear once corrected', async () => {
      await D().getByLabel('Description', { exact: true }).fill('Valid');
      await D().getByLabel('Amount', { exact: true }).fill('5');
      await D().getByRole('button', { name: 'Save' }).click();
      await D().waitFor({ state: 'hidden', timeout: T });
      await A(`/api/transactions/${(await A('/api/transactions')).body.data[0].id}`, { method: 'DELETE' });
      await page.reload();
    });
    await check('4.6', 'Cancel closes modal without saving', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await D().getByLabel('Description', { exact: true }).fill('Should not save');
      await D().getByRole('button', { name: 'Cancel' }).click();
      await D().waitFor({ state: 'hidden', timeout: T });
      eq((await A('/api/transactions')).body.total, 0);
    });
    await check('4.7', 'Escape closes modal', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await D().waitFor({ timeout: T });
      await page.keyboard.press('Escape');
      await D().waitFor({ state: 'hidden', timeout: T });
    });
    await check('4.8', 'create 12.50 expense -> toast, row shows $12.50, API amountCents=1250', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await D().getByLabel('Type', { exact: true }).selectOption('expense');
      await D().getByLabel('Category', { exact: true }).selectOption({ label: 'Groceries' });
      await D().getByLabel('Amount', { exact: true }).fill('12.50');
      await D().getByLabel('Date', { exact: true }).fill(today);
      await D().getByLabel('Description', { exact: true }).fill('Lunch, "special"');
      await D().getByLabel('Notes', { exact: true }).fill('with comma, and quote');
      await D().getByRole('button', { name: 'Save' }).click();
      await page.getByTestId('toast').first().waitFor({ timeout: T });
      const row = page.getByTestId('transaction-row').filter({ hasText: 'Lunch' });
      await row.waitFor({ timeout: T });
      assert((await row.innerText()).includes('$12.50'), `row: ${await row.innerText()}`);
      const t = (await A('/api/transactions')).body.data[0];
      eq(t.amountCents, 1250, 'cents'); eq(t.categoryId, catId('Groceries')); eq(t.date, today); eq(t.notes, 'with comma, and quote');
    });
    await check('4.9', 'amount "1,234.50" or "1234.5" accepted correctly', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await D().getByLabel('Type', { exact: true }).selectOption('income');
      await D().getByLabel('Category', { exact: true }).selectOption({ label: 'Salary' });
      await D().getByLabel('Amount', { exact: true }).fill('1234.5');
      await D().getByLabel('Description', { exact: true }).fill('Pay');
      await D().getByRole('button', { name: 'Save' }).click();
      const row = page.getByTestId('transaction-row').filter({ hasText: 'Pay' });
      await row.waitFor({ timeout: T });
      assert((await row.innerText()).includes('$1,234.50'), `row: ${await row.innerText()}`);
      const t = (await A('/api/transactions?type=income')).body.data[0];
      eq(t.amountCents, 123450); eq(t.date, today, 'default date');
    });
    await check('4.10', 'edit pre-fills all fields, changing amount saves', async () => {
      const row = page.getByTestId('transaction-row').filter({ hasText: 'Lunch' });
      await row.getByRole('button', { name: 'Edit' }).click();
      await D().waitFor({ timeout: T });
      eq(await D().getByLabel('Amount', { exact: true }).inputValue(), '12.50', 'amount prefill');
      eq(await D().getByLabel('Description', { exact: true }).inputValue(), 'Lunch, "special"');
      eq(await D().getByLabel('Notes', { exact: true }).inputValue(), 'with comma, and quote');
      eq(await D().getByLabel('Date', { exact: true }).inputValue(), today);
      eq(await D().getByLabel('Type', { exact: true }).inputValue(), 'expense');
      await D().getByLabel('Amount', { exact: true }).fill('20');
      await D().getByRole('button', { name: 'Save' }).click();
      await page.getByTestId('transaction-row').filter({ hasText: '$20.00' }).waitFor({ timeout: T });
      eq((await A('/api/transactions?type=expense')).body.data[0].amountCents, 2000);
    });
    await check('4.11', 'delete transaction with Confirm', async () => {
      const row = page.getByTestId('transaction-row').filter({ hasText: 'Pay' });
      await row.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('dialog').waitFor({ timeout: T });
      await page.getByRole('button', { name: 'Confirm' }).click();
      await row.waitFor({ state: 'detached', timeout: T });
      eq((await A('/api/transactions?type=income')).body.total, 0);
    });
    await check('4.12', 'in-use category delete shows server message visibly', async () => {
      await page.goto(baseA + '/categories');
      const row = page.getByTestId('category-row').filter({ hasText: 'Groceries' });
      await row.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Confirm' }).click();
      await page.waitForTimeout(600);
      const body = (await page.locator('body').innerText()).toLowerCase();
      assert(/in use|referenced|cannot be deleted|used by|transactions|budgets/.test(body.replace(/groceries/g, '')), 'no in-use message visible');
      eq(await page.getByTestId('category-row').filter({ hasText: 'Groceries' }).count(), 1, 'row still there');
      await page.getByTestId('toast').first().waitFor({ timeout: 1500 });
    });

    // ---- 5. Budgets (empty, but with categories)
    await page.goto(baseA + '/budgets');
    await check('5.1', 'month-select is month input defaulting to current month', async () => {
      const m = page.getByTestId('month-select');
      eq(await m.inputValue(), curMonth);
      eq(await m.getAttribute('type'), 'month');
    });
    await check('5.2', 'Add budget form: labels Category/Limit; only expense categories', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add budget' }).click();
      await D().waitFor({ timeout: T });
      const opts = await D().getByLabel('Category').locator('option').allInnerTexts();
      assert(opts.includes('Groceries') && opts.includes('Rent') && !opts.includes('Salary'), `opts ${opts}`);
      await D().getByLabel('Limit').waitFor();
    });
    await check('5.3', 'invalid limits (0, abc, blank) -> form-error', async () => {
      for (const v of ['0', 'abc', '']) {
        await D().getByLabel('Limit').fill(v);
        await D().getByRole('button', { name: 'Save' }).click();
        await D().getByTestId('form-error').first().waitFor({ timeout: T });
      }
      eq((await A(`/api/budgets?month=${curMonth}`)).body.length, 0);
    });
    await check('5.4', 'create Groceries budget 100 -> toast + budget-row with limit/spent/remaining', async () => {
      await D().getByLabel('Category').selectOption({ label: 'Groceries' });
      await D().getByLabel('Limit').fill('100');
      await D().getByRole('button', { name: 'Save' }).click();
      const row = page.getByTestId('budget-row').filter({ hasText: 'Groceries' });
      await row.waitFor({ timeout: T });
      const t = await row.innerText();
      assert(t.includes('$100.00') && t.includes('$20.00') && t.includes('$80.00'), `row: ${t}`);
      assert((await row.locator('[role="progressbar"], progress').count()) >= 1, 'no progressbar element');
      await page.getByTestId('toast').first().waitFor({ timeout: T });
    });
    await check('5.5', 'duplicate budget -> visible error', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add budget' }).click();
      await D().getByLabel('Category').selectOption({ label: 'Groceries' });
      await D().getByLabel('Limit').fill('50');
      await D().getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(600);
      const txt = (await page.locator('body').innerText()).toLowerCase();
      assert(/already|exists|duplicate|conflict/.test(txt), 'no duplicate message');
      await page.getByRole('button', { name: 'Cancel' }).click();
    });
    await check('5.6', 'edit budget limit', async () => {
      const row = page.getByTestId('budget-row').filter({ hasText: 'Groceries' });
      await row.getByRole('button', { name: 'Edit' }).click();
      await D().waitFor({ timeout: T });
      eq(await D().getByLabel('Limit').inputValue(), '100.00', 'prefill');
      await D().getByLabel('Limit').fill('10');
      await D().getByRole('button', { name: 'Save' }).click();
      await D().waitFor({ state: 'hidden', timeout: T });
      const t = await row.innerText();
      assert(t.includes('$10.00'), `row ${t}`);
      assert(/over|exceed|-\$10\.00|\$10\.00 over/i.test(t), `over-budget not indicated: ${t}`);
    });
    await check('5.7', 'month change swaps rows (previous month empty)', async () => {
      const prev = `${now.getFullYear() - (now.getMonth() === 0 ? 1 : 0)}-${String(now.getMonth() === 0 ? 12 : now.getMonth()).padStart(2, '0')}`;
      await page.getByTestId('month-select').fill(prev);
      await page.getByTestId('empty-state').first().waitFor({ timeout: T });
      eq(await page.getByTestId('budget-row').count(), 0);
      await page.getByTestId('month-select').fill(curMonth);
      await page.getByTestId('budget-row').first().waitFor({ timeout: T });
    });
    await check('5.8', 'delete budget with Confirm', async () => {
      const row = page.getByTestId('budget-row').filter({ hasText: 'Groceries' });
      await row.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Confirm' }).click();
      await row.waitFor({ state: 'detached', timeout: T });
      eq((await A(`/api/budgets?month=${curMonth}`)).body.length, 0);
    });

    // ---- 8. Keyboard / focus (desktop, empty-ish db)
    await page.goto(baseA + '/transactions');
    await check('8.1', 'Tab reaches nav links and primary buttons; focus is visibly styled', async () => {
      await page.getByRole('heading', { level: 1 }).waitFor();
      const seen = new Set(); let styled = 0; let total = 0;
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const e = document.activeElement; if (!e || e === document.body) return null;
          const s = getComputedStyle(e);
          const vis = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
          return { name: (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().slice(0, 40), vis: !!vis };
        });
        if (info) { seen.add(info.name); total++; if (info.vis) styled++; }
      }
      for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets', 'Add transaction', 'Export CSV']) assert([...seen].some((s) => s.includes(n)), `Tab never reached "${n}"; saw ${[...seen].join(' / ')}`);
      assert(styled === total, `${total - styled}/${total} focused elements have no visible focus style`);
    });
    await check('8.2', 'modal traps focus (Tab x15 and Shift+Tab stay inside) and Escape returns focus to trigger', async () => {
      const trigger = page.getByRole('button', { name: 'Add transaction' });
      await trigger.focus();
      await page.keyboard.press('Enter');
      await D().waitFor({ timeout: T });
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press('Tab');
        assert(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `focus escaped on Tab #${i + 1}`);
      }
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press('Shift+Tab');
        assert(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `focus escaped on Shift+Tab #${i + 1}`);
      }
      await page.keyboard.press('Escape');
      await D().waitFor({ state: 'hidden', timeout: T });
      assert(await page.evaluate(() => document.activeElement?.textContent?.includes('Add transaction')), 'focus not returned to trigger');
    });
    await check('8.3', 'Enter submits form from a text field', async () => {
      await clearToasts(page); await page.getByRole('button', { name: 'Add transaction' }).click();
      await D().getByLabel('Category', { exact: true }).selectOption({ label: 'Groceries' });
      await D().getByLabel('Amount', { exact: true }).fill('3');
      await D().getByLabel('Description', { exact: true }).fill('Enter submit');
      await D().getByLabel('Description', { exact: true }).press('Enter');
      await page.getByTestId('transaction-row').filter({ hasText: 'Enter submit' }).waitFor({ timeout: T });
      const t = (await A('/api/transactions')).body.data.find((x) => x.description === 'Enter submit');
      await A(`/api/transactions/${t.id}`, { method: 'DELETE' });
    });
    await check('8.4', 'ConfirmDialog is role=dialog with keyboard Escape cancel', async () => {
      await page.goto(baseA + '/categories');
      await page.getByTestId('category-row').first().getByRole('button', { name: 'Delete' }).click();
      await D().waitFor({ timeout: T });
      await page.keyboard.press('Escape');
      await D().waitFor({ state: 'hidden', timeout: T });
    });

    // ---- Phase A mobile
    const mctx = await newCtx(browser, true, 'A-mobile');
    const mp = await mctx.newPage();
    curPage = mp;
    await mp.goto(baseA + '/');
    await check('M.1', 'mobile: nav visible and every link works', async () => {
      await mp.getByTestId('nav').waitFor({ timeout: T });
      for (const [name, path] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']]) {
        await mp.getByRole('link', { name }).click();
        await mp.waitForURL(baseA + path, { timeout: T });
      }
    });
    for (const path of ['/', '/transactions', '/categories', '/budgets']) {
      await check('M.2', `mobile: no horizontal overflow on ${path}`, async () => {
        await mp.goto(baseA + path);
        await mp.getByRole('heading', { level: 1 }).waitFor();
        await mp.waitForTimeout(300);
        const w = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        assert(w.sw <= w.cw + 1, `scrollWidth ${w.sw} > ${w.cw}`);
      });
    }
    await check('M.3', 'mobile: create category flow (Save reachable above bottom nav)', async () => {
      await mp.goto(baseA + '/categories');
      await mp.getByRole('button', { name: 'Add category' }).click();
      await mp.getByLabel('Name').fill('Mobile Cat');
      await mp.getByRole('button', { name: 'Save' }).click({ timeout: T });
      await mp.getByTestId('category-row').filter({ hasText: 'Mobile Cat' }).waitFor({ timeout: T });
      await mp.getByTestId('toast').first().waitFor({ timeout: T });
    });
    await check('M.4', 'mobile: create transaction flow', async () => {
      await mp.goto(baseA + '/transactions');
      await clearToasts(mp); await mp.getByRole('button', { name: 'Add transaction' }).click();
      const d = mp.getByRole('dialog');
      await d.getByLabel('Category', { exact: true }).selectOption({ label: 'Rent' });
      await d.getByLabel('Amount', { exact: true }).fill('7.25');
      await d.getByLabel('Description', { exact: true }).fill('Mobile tx');
      await d.getByRole('button', { name: 'Save' }).click({ timeout: T });
      await mp.getByTestId('transaction-row').filter({ hasText: 'Mobile tx' }).waitFor({ timeout: T });
      assert((await mp.getByTestId('transaction-row').filter({ hasText: 'Mobile tx' }).innerText()).includes('$7.25'), 'amount');
    });
    await check('M.5', 'mobile: bottom nav does not cover last row / Save button hit-test', async () => {
      await clearToasts(mp); await mp.getByRole('button', { name: 'Add transaction' }).click();
      const d = mp.getByRole('dialog');
      const box = await d.getByRole('button', { name: 'Save' }).boundingBox();
      const navBox = await mp.getByTestId('nav').boundingBox();
      const top = await mp.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest('[role="dialog"]') ? 'dialog' : e?.closest('[data-testid="nav"]') ? 'nav' : 'other'; }, [box.x + box.width / 2, box.y + box.height / 2]);
      assert(top === 'dialog', `Save button covered by ${top}; save y=${box.y + box.height} navTop=${navBox.y}`);
      await mp.keyboard.press('Escape');
    });
    await mctx.close();
    await ctx.close();
    stopAll();

    // =====================================================================
    // PHASE B: seeded database
    // =====================================================================
    const portB = 4302;
    const baseB = `http://localhost:${portB}`;
    const seedDb = join(tmp, 'seed.db');
    const seed = spawnSync('npm', ['run', 'seed'], { cwd: appDir, env: { ...process.env, DB_PATH: seedDb }, shell: true, encoding: 'utf8' });
    console.log('seed exit', seed.status);
    await startServer(portB, seedDb);
    const B = api(baseB);
    const ctxB = await newCtx(browser, false, 'B-desktop');
    const pb = await ctxB.newPage();
    curPage = pb;

    // ---- 6 Dashboard
    await pb.goto(baseB + '/');
    const sumFor = async (m) => (await B(`/api/summary?month=${m}`)).body;
    await check('6.1', 'dashboard month-select defaults to current month (type=month)', async () => {
      await pb.getByTestId('month-select').waitFor({ timeout: T });
      eq(await pb.getByTestId('month-select').inputValue(), curMonth);
      eq(await pb.getByTestId('month-select').getAttribute('type'), 'month');
    });
    await check('6.2', 'summary-income/expense/net equal formatted /api/summary', async () => {
      const s = await sumFor(curMonth);
      await pb.getByTestId('summary-income').waitFor({ timeout: T });
      eq((await pb.getByTestId('summary-income').innerText()).trim(), money(s.incomeCents), 'income');
      eq((await pb.getByTestId('summary-expense').innerText()).trim(), money(s.expenseCents), 'expense');
      eq((await pb.getByTestId('summary-net').innerText()).trim(), money(s.netCents), 'net');
    });
    await check('6.3', 'changing month updates all three summaries (each of last 5 months)', async () => {
      for (let k = 1; k <= 5; k++) {
        const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
        const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        await pb.getByTestId('month-select').fill(m);
        const s = await sumFor(m);
        await pb.waitForFunction(([id, v]) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() === v, ['summary-net', money(s.netCents)], { timeout: T }).catch(() => {});
        eq((await pb.getByTestId('summary-income').innerText()).trim(), money(s.incomeCents), `${m} income`);
        eq((await pb.getByTestId('summary-expense').innerText()).trim(), money(s.expenseCents), `${m} expense`);
        eq((await pb.getByTestId('summary-net').innerText()).trim(), money(s.netCents), `${m} net`);
      }
      await pb.getByTestId('month-select').fill(curMonth);
    });
    await check('6.4', 'charts render svg (>=2: category + trend) with legend of category names', async () => {
      await pb.goto(baseB + '/');
      await pb.getByTestId('summary-income').waitFor({ timeout: T });
      await pb.waitForTimeout(1200);
      const n = await pb.locator('main svg.recharts-surface, main .recharts-wrapper svg').count();
      assert(n >= 2, `chart svgs: ${n}`);
      const s = await sumFor(curMonth);
      const body = await pb.locator('main').innerText();
      for (const c of s.byCategory.slice(0, 3)) assert(body.includes(c.name), `legend/category "${c.name}" not visible`);
    });
    await check('6.5', 'budget progress list shows each budget; over-budget styled distinctly', async () => {
      const s = await sumFor(curMonth);
      assert(s.budgets.length >= 3, 'seed has <3 budgets');
      const bars = pb.locator('main [role="progressbar"]');
      assert((await bars.count()) >= s.budgets.length, `progressbars ${await bars.count()}`);
      const over = s.budgets.filter((b) => b.percentUsed > 100).length;
      console.log(`     (info: ${over} over-budget in seed for ${curMonth})`);
    });
    await check('6.6', 'over-budget vs normal bar differ in colour (budgets page, forced over-budget)', async () => {
      const cats = (await B('/api/categories?type=expense')).body;
      const bs = (await B(`/api/budgets?month=${curMonth}`)).body;
      const free = cats.find((c) => !bs.some((b) => b.categoryId === c.id));
      const r = await B('/api/budgets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ categoryId: free.id, month: curMonth, limitCents: 1 }) });
      assert(r.status === 201, 'setup budget');
      const tx = await B('/api/transactions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'expense', amountCents: 5000, categoryId: free.id, date: today, description: 'Over budget probe' }) });
      assert(tx.status === 201, 'setup tx');
      await pb.goto(baseB + '/budgets');
      const rows = pb.getByTestId('budget-row');
      await rows.first().waitFor({ timeout: T });
      const colours = await rows.evaluateAll((els) => els.map((el) => {
        const bar = el.querySelector('[role="progressbar"] > *') || el.querySelector('[role="progressbar"]');
        const pb = el.querySelector('[role="progressbar"]');
        return { txt: el.innerText, bg: bar ? getComputedStyle(bar).backgroundColor : null, now: pb?.getAttribute('aria-valuenow'), max: pb?.getAttribute('aria-valuemax') };
      }));
      const overRow = colours.find((c) => c.txt.includes('Over budget') || /over/i.test(c.txt) && c.txt.includes('$0.01'));
      assert(overRow, 'no over-budget text for forced row');
      const normal = colours.find((c) => c !== overRow && !/over/i.test(c.txt));
      assert(normal && overRow.bg !== normal.bg, `over bg=${overRow.bg} normal bg=${normal?.bg}`);
      await pb.screenshot({ path: join(screensDir, 'qa-budgets-over-budget-info.png') });
    });
    await check('6.7', 'dashboard shows budget over-limit warning for forced over-budget row', async () => {
      await pb.goto(baseB + '/');
      await pb.getByTestId('summary-income').waitFor({ timeout: T });
      const txt = await pb.locator('main').innerText();
      assert(/over/i.test(txt), 'no "over" wording on dashboard');
    });

    // ---- 4 filters / pagination / export on seeded data
    await pb.goto(baseB + '/transactions');
    const total0 = (await B('/api/transactions')).body.total;
    await check('4.20', 'seeded: 20 rows on first page', async () => {
      await pb.getByTestId('transaction-row').first().waitFor({ timeout: T });
      eq(await pb.getByTestId('transaction-row').count(), Math.min(20, total0));
    });
    await check('4.21', 'pagination-next/prev change page; prev disabled on page 1', async () => {
      assert(total0 > 20, 'seed < 21 tx');
      assert(await pb.getByTestId('pagination-prev').isDisabled(), 'prev not disabled on p1');
      const first = await pb.getByTestId('transaction-row').first().textContent();
      await pb.getByTestId('pagination-next').click();
      await pb.waitForFunction((f) => document.querySelector('[data-testid="transaction-row"]')?.textContent !== f, first, { timeout: T });
      const p2 = (await B('/api/transactions?page=2')).body.data;
      eq(await pb.getByTestId('transaction-row').count(), p2.length, 'page2 rows');
      assert((await pb.getByTestId('transaction-row').first().innerText()).includes(p2[0].description), 'page 2 first row mismatch');
      await pb.getByTestId('pagination-prev').click();
      await pb.waitForFunction((f) => document.querySelector('[data-testid="transaction-row"]')?.textContent === f, first, { timeout: T });
    });
    await check('4.22', 'last page: next disabled, row count = total % 20', async () => {
      const pages = Math.ceil(total0 / 20);
      for (let i = 1; i < pages; i++) { await pb.getByTestId('pagination-next').click(); await pb.waitForTimeout(250); }
      assert(await pb.getByTestId('pagination-next').isDisabled(), 'next not disabled on last page');
      eq(await pb.getByTestId('transaction-row').count(), total0 - (pages - 1) * 20);
      await pb.goto(baseB + '/transactions');
    });
    await check('4.23', 'filter-type options values "", expense, income; selecting filters rows', async () => {
      const vals = await pb.getByTestId('filter-type').locator('option').evaluateAll((o) => o.map((x) => x.value));
      eq(vals.join('|'), '|expense|income');
      await pb.getByTestId('filter-type').selectOption('income');
      const inc = (await B('/api/transactions?type=income')).body;
      await pb.waitForFunction((n) => document.querySelectorAll('[data-testid="transaction-row"]').length === n, Math.min(20, inc.total), { timeout: T });
      const typesText = await pb.getByTestId('transaction-row').allInnerTexts();
      assert(typesText.every((t) => /income/i.test(t)), 'non-income row visible');
    });
    await check('4.24', 'category filter offers categories and filters', async () => {
      await pb.getByTestId('filter-type').selectOption('');
      const cats = (await B('/api/categories')).body;
      const c = cats.find((x) => x.type === 'expense');
      await pb.getByLabel('Group').selectOption({ label: c.name });
      const exp = (await B(`/api/transactions?categoryId=${c.id}`)).body;
      await pb.waitForFunction((n) => document.querySelectorAll('[data-testid="transaction-row"]').length === n, Math.min(20, exp.total), { timeout: T });
      assert((await pb.getByTestId('transaction-row').allInnerTexts()).every((t) => t.includes(c.name)), 'other category visible');
    });
    await check('4.25', 'search-input filters by description (debounced)', async () => {
      await pb.getByLabel('Group').selectOption('');
      const sample = (await B('/api/transactions')).body.data[0].description;
      const q = sample.slice(0, 5);
      await pb.getByTestId('search-input').fill(q);
      const exp = (await B(`/api/transactions?q=${encodeURIComponent(q)}`)).body;
      await pb.waitForFunction((n) => document.querySelectorAll('[data-testid="transaction-row"]').length === n, Math.min(20, exp.total), { timeout: T });
      await pb.getByTestId('search-input').fill('zzzz-no-match');
      await pb.getByTestId('empty-state').waitFor({ timeout: T });
      await pb.getByTestId('search-input').fill('');
      await pb.getByTestId('transaction-row').first().waitFor({ timeout: T });
    });
    await check('4.26', 'date range filter (From/To) restricts rows', async () => {
      const from = `${curMonth}-01`;
      await pb.getByLabel('From', { exact: true }).fill(from);
      await pb.getByLabel('To', { exact: true }).fill(today);
      const exp = (await B(`/api/transactions?from=${from}&to=${today}`)).body;
      await pb.waitForFunction((n) => document.querySelectorAll('[data-testid="transaction-row"]').length === n, Math.min(20, exp.total), { timeout: T });
    });
    await check('4.27', 'from > to shows a visible message instead of silent failure', async () => {
      await pb.getByLabel('From', { exact: true }).fill(today);
      await pb.getByLabel('To', { exact: true }).fill(`${curMonth}-01`);
      await pb.waitForTimeout(500);
      const t = await pb.locator('main').innerText();
      assert(/start date|before|after|invalid|must not/i.test(t), 'no message for inverted range');
    });
    await check('4.28', 'sort control reorders (amount high->low)', async () => {
      await pb.getByRole('button', { name: 'Clear filters' }).click();
      const sortSel = pb.getByLabel('Sort by');
      const labels = await sortSel.locator('option').allInnerTexts();
      const hi = await sortSel.locator('option').evaluateAll((o) => o.map((x) => x.value));
      assert(hi.includes('-amount') && hi.includes('amount') && hi.includes('date'), `sort values ${hi} / ${labels}`);
      await sortSel.selectOption('-amount');
      const exp = (await B('/api/transactions?sort=-amount')).body.data;
      await pb.waitForFunction((d) => document.querySelector('[data-testid="transaction-row"]')?.textContent?.includes(d), exp[0].description, { timeout: T });
      const amts = (await pb.getByTestId('transaction-row').allInnerTexts()).map((t) => Number((t.match(/\$([\d,]+\.\d\d)/)?.[1] ?? 'NaN').replace(/,/g, '')));
      for (let i = 1; i < amts.length; i++) assert(amts[i - 1] >= amts[i], `not sorted desc at ${i}: ${amts}`);
      await sortSel.selectOption('amount');
      await pb.waitForTimeout(500);
      const a2 = (await pb.getByTestId('transaction-row').allInnerTexts()).map((t) => Number((t.match(/\$([\d,]+\.\d\d)/)?.[1] ?? 'NaN').replace(/,/g, '')));
      for (let i = 1; i < a2.length; i++) assert(a2[i - 1] <= a2[i], `not sorted asc at ${i}: ${a2}`);
    });
    await check('4.29', 'filter change resets to page 1', async () => {
      await pb.getByLabel('Sort by').selectOption('-date');
      await pb.getByTestId('transaction-row').first().waitFor();
      await pb.getByTestId('pagination-next').click();
      await pb.waitForTimeout(300);
      await pb.getByTestId('filter-type').selectOption('expense');
      await pb.waitForTimeout(500);
      const exp = (await B('/api/transactions?type=expense')).body.data;
      assert((await pb.getByTestId('transaction-row').first().innerText()).includes(exp[0].description), 'did not reset to page 1');
      await pb.getByTestId('filter-type').selectOption('');
    });
    await check('4.30', 'Export CSV downloads file; header exact; honours filter', async () => {
      await pb.getByTestId('filter-type').selectOption('income');
      await pb.waitForTimeout(500);
      const [dl] = await Promise.all([pb.waitForEvent('download', { timeout: 6000 }), pb.getByRole('button', { name: 'Export CSV' }).click()]);
      const path = await dl.path();
      const csv = readFileSync(path, 'utf8').replace(/^﻿/, '');
      const lines = csv.trim().split(/\r?\n/);
      eq(lines[0], 'id,date,type,category,description,amount,notes', 'header');
      const inc = (await B('/api/transactions?type=income')).body.total;
      eq(lines.length - 1, inc, 'income row count');
      assert(lines.slice(1).every((l) => l.includes(',income,')), 'non-income row in export');
      await pb.getByTestId('filter-type').selectOption('');
    });
    await check('4.31', 'Export CSV with unfiltered list exports ALL rows (not just page)', async () => {
      const [dl] = await Promise.all([pb.waitForEvent('download', { timeout: 6000 }), pb.getByRole('button', { name: 'Export CSV' }).click()]);
      const lines = readFileSync(await dl.path(), 'utf8').trim().split(/\r?\n/);
      assert(lines.length - 1 >= total0, `rows ${lines.length - 1} < ${total0}`);
    });
    await check('4.32', 'Export CSV honours category + search + date filters', async () => {
      const c = (await B('/api/categories?type=expense')).body[0];
      await pb.getByLabel('Group').selectOption({ label: c.name });
      await pb.getByLabel('From', { exact: true }).fill(`${curMonth}-01`);
      await pb.waitForTimeout(600);
      const exp = (await B(`/api/transactions/export.csv?categoryId=${c.id}&from=${curMonth}-01`)).body;
      const [dl] = await Promise.all([pb.waitForEvent('download', { timeout: 6000 }), pb.getByRole('button', { name: 'Export CSV' }).click()]);
      const got = readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').trim();
      eq(got.split(/\r?\n/).length, exp.trim().split(/\r?\n/).length, 'filtered row count');
    });
    await check('4.33', 'seeded: category delete (in use) shows server message', async () => {
      await pb.goto(baseB + '/categories');
      const row = pb.getByTestId('category-row').first();
      const name = (await row.innerText()).split('\n')[0];
      await row.getByRole('button', { name: 'Delete' }).click();
      await pb.getByRole('button', { name: 'Confirm' }).click();
      await pb.waitForTimeout(700);
      const body = (await pb.locator('body').innerText()).toLowerCase();
      assert(/in use|referenced|cannot be deleted|used by|still/.test(body), `no in-use message (row ${name})`);
      await pb.getByTestId('toast').first().waitFor({ timeout: 1500 });
    });
    await check('3.30', 'categories page lists >=8 seeded rows with swatches, both types', async () => {
      assert((await pb.getByTestId('category-row').count()) >= 8, 'rows');
      const t = await pb.locator('main').innerText();
      assert(/income/i.test(t) && /expense/i.test(t), 'types');
    });

    // ---- 7 async failures
    await check('7.1', 'route-intercepted 500 on list GET shows human-readable error (transactions)', async () => {
      await pb.route('**/api/transactions?**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Something broke on the server' } }) }));
      await pb.goto(baseB + '/transactions');
      await pb.waitForTimeout(800);
      const t = await pb.locator('body').innerText();
      assert(/something broke|went wrong|error|failed|try again/i.test(t), `no error visible: ${t.slice(0, 200)}`);
      await pb.unroute('**/api/transactions?**');
    });
    await check('7.2', 'dashboard summary 500 -> visible error', async () => {
      await pb.route('**/api/summary**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Summary unavailable' } }) }));
      await pb.goto(baseB + '/');
      await pb.waitForTimeout(800);
      const t = await pb.locator('body').innerText();
      assert(/summary unavailable|went wrong|error|failed|try again/i.test(t), `no error visible: ${t.slice(0, 200)}`);
      await pb.unroute('**/api/summary**');
    });
    await check('7.3', 'budgets list 500 -> visible error', async () => {
      await pb.route('**/api/budgets**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Budgets unavailable' } }) }));
      await pb.goto(baseB + '/budgets');
      await pb.waitForTimeout(800);
      const t = await pb.locator('body').innerText();
      assert(/budgets unavailable|went wrong|error|failed|try again/i.test(t), `no error visible: ${t.slice(0, 200)}`);
      await pb.unroute('**/api/budgets**');
    });
    await check('7.4', 'categories list 500 -> visible error', async () => {
      await pb.route('**/api/categories**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Categories unavailable' } }) }));
      await pb.goto(baseB + '/categories');
      await pb.waitForTimeout(800);
      const t = await pb.locator('body').innerText();
      assert(/categories unavailable|went wrong|error|failed|try again/i.test(t), `no error visible: ${t.slice(0, 200)}`);
      await pb.unroute('**/api/categories**');
    });
    await check('7.5', 'transaction create POST 500 -> visible error, modal stays with data', async () => {
      await pb.goto(baseB + '/transactions');
      await clearToasts(pb); await pb.getByRole('button', { name: 'Add transaction' }).click();
      await pb.route('**/api/transactions', (r) => r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Could not save right now' } }) }) : r.continue());
      const d = pb.getByRole('dialog');
      await d.getByLabel('Category', { exact: true }).selectOption({ index: 1 });
      await d.getByLabel('Amount', { exact: true }).fill('9');
      await d.getByLabel('Description', { exact: true }).fill('Will fail');
      await d.getByRole('button', { name: 'Save' }).click();
      await pb.waitForTimeout(700);
      const t = await pb.locator('body').innerText();
      assert(/could not save right now/i.test(t), 'server message not visible');
      assert(await d.isVisible(), 'modal closed after failure');
      eq(await d.getByLabel('Description', { exact: true }).inputValue(), 'Will fail', 'input preserved');
      await pb.unroute('**/api/transactions');
      await pb.keyboard.press('Escape');
    });
    await check('7.6', 'network failure (aborted request) on delete -> visible error', async () => {
      await pb.route('**/api/transactions/*', (r) => r.request().method() === 'DELETE' ? r.abort('connectionrefused') : r.continue());
      await pb.getByTestId('transaction-row').first().getByRole('button', { name: 'Delete' }).click();
      await pb.getByRole('button', { name: 'Confirm' }).click();
      await pb.waitForTimeout(800);
      const t = (await pb.locator('body').innerText()).toLowerCase();
      assert(/network|could not|unable|failed|error|try again|connect/.test(t), `no error: ${t.slice(0, 200)}`);
      await pb.unroute('**/api/transactions/*');
    });
    await check('7.7', 'loading state visible while list request is slow', async () => {
      await pb.route('**/api/summary**', async (r) => { await new Promise((x) => setTimeout(x, 1500)); try { await r.continue(); } catch { /* route removed */ } });
      await pb.goto(baseB + '/');
      await pb.waitForTimeout(500);
      const busy = await pb.evaluate(() => ({ b: !!document.querySelector('[aria-busy="true"], [role="status"], .animate-pulse, .animate-spin'), t: document.body.innerText }));
      assert(busy.b || /loading/i.test(busy.t), 'no loading indicator');
      await pb.unroute('**/api/summary**');
    });

    // ---- 8.5 console errors tour
    await check('8.5', 'no console errors/warnings visiting every page (seeded)', async () => {
      const before = consoleIssues.length;
      for (const p of ['/', '/transactions', '/categories', '/budgets']) { await pb.goto(baseB + p); await pb.waitForTimeout(700); }
      const fresh = consoleIssues.slice(before).filter((l) => !/Failed to load resource.*(500|abort)/.test(l));
      assert(fresh.length === 0, fresh.join(' || '));
    });
    await ctxB.close();

    // ---- 7.8 real server death mid-session
    const portC = 4303;
    const baseC = `http://localhost:${portC}`;
    const srvC = await startServer(portC, join(tmp, 'c.db'));
    const ctxC = await newCtx(browser, false, 'C');
    const pc = await ctxC.newPage();
    curPage = pc;
    await pc.goto(baseC + '/categories');
    await pc.getByTestId('empty-state').first().waitFor({ timeout: T });
    spawnSync('taskkill', ['/PID', String(srvC.pid), '/F', '/T'], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
    await check('7.8', 'server killed mid-session: create category shows visible error (no silent failure)', async () => {
      await pc.getByRole('button', { name: 'Add category' }).click();
      await pc.getByLabel('Name').fill('Ghost');
      await pc.getByRole('button', { name: 'Save' }).click();
      await pc.waitForFunction(() => /network|could not|unable|failed|error|try again|connect|reach/i.test(document.body.innerText.replace(/Ledgerly/g,'')), null, { timeout: 12000 }).catch(() => {});
      const t = (await pc.locator('body').innerText()).toLowerCase();
      assert(/network|could not|unable|failed|error|try again|connect|reach/.test(t), `no error: ${t.slice(0, 300)}`);
    });
    await check('7.9', 'server killed: reload route shows something (not blank)', async () => {
      await pc.keyboard.press('Escape');
      await pc.getByRole('link', { name: 'Budgets' }).click();
      await pc.waitForFunction(() => /network|could not|unable|failed|error|try again|connect|reach/i.test(document.body.innerText.replace(/Ledgerly/g,'')), null, { timeout: 12000 }).catch(() => {});
      const t = (await pc.locator('body').innerText()).toLowerCase();
      assert(/network|could not|unable|failed|error|try again|connect|reach/.test(t), `no error: ${t.slice(0, 300)}`);
    });
    await ctxC.close();
  } finally {
    await browser.close();
    stopAll();
  }

  // ---------- summary ----------
  console.log('\n=== CONSOLE ISSUES ===');
  const uniq = [...new Set(consoleIssues)];
  console.log(uniq.length ? uniq.join('\n') : '(none)');
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n=== RESULT: ${pass}/${results.length} passed ===`);
  for (const r of results.filter((x) => !x.ok)) console.log(`FAIL ${r.id} ${r.name}\n   ${r.msg}`);
  process.exitCode = pass === results.length && uniq.length === 0 ? 0 : 1;
}

main().catch((e) => { console.error('HARNESS ERROR', e); stopAll(); process.exit(2); });
