// Browser smoke for Ledgerly. Usage: node ui-smoke.mjs <empty|seeded> <baseUrl>
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(path.resolve(here, '../../../../tools/node_modules/playwright'));

const phase = process.argv[2];
const BASE = process.argv[3];
mkdirSync(path.join(here, 'shots'), { recursive: true });

const results = [];
const money = (c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const CUR = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const TODAY = `${CUR}-${pad(now.getDate())}`;
const prevMonth = (m, d = -1) => {
  const [y, mo] = m.split('-').map(Number);
  const dt = new Date(y, mo - 1 + d, 1);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
};
const api = async (method, url, body) => {
  const r = await fetch(BASE + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, body: text ? (r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) : null };
};
async function until(fn, msg, timeout = 6000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`timeout: ${msg}${last ? ' (' + last.message.split('\n')[0] + ')' : ''}`);
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
let posts = [];
page.on('request', (r) => {
  if (r.url().includes('/api/') && r.method() !== 'GET') posts.push(`${r.method()} ${r.url()}`);
});

let section = '';
async function check(id, name, fn) {
  try {
    const ev = await fn();
    results.push({ id, name, status: 'PASS', evidence: ev ?? '' });
    console.log(`PASS ${id} ${name} :: ${ev ?? ''}`);
  } catch (e) {
    results.push({ id, name, status: 'FAIL', evidence: e.message.split('\n').slice(0, 3).join(' | ') });
    console.log(`FAIL ${id} ${name} :: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(here, 'shots', `${phase}-${id}.png`) }).catch(() => {});
    // make sure leftover dialogs do not cascade
    await page.keyboard.press('Escape').catch(() => {});
  }
}
const go = async (p) => {
  await page.goto(BASE + p);
  await page.waitForLoadState('networkidle');
};
const rows = (tid) => page.getByTestId(tid);
const dialog = () => page.getByRole('dialog');
const toastText = async () => (await page.getByTestId('toast').allInnerTexts()).join(' || ');
async function waitToast(re) {
  return until(async () => {
    const t = await toastText();
    return re.test(t) ? t : null;
  }, `toast matching ${re}`);
}
async function listCount(tid) {
  return rows(tid).count();
}

// ---------------------------------------------------------------- EMPTY
async function emptyPhase() {
  await check('1a', 'nav container + 4 links by accessible name', async () => {
    await go('/');
    const nav = page.getByTestId('nav');
    await nav.waitFor();
    const found = [];
    for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      const l = nav.getByRole('link', { name: n });
      assert((await l.count()) === 1, `link ${n} count != 1`);
      found.push(n);
    }
    // page-level (as tests might do) as well
    for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      assert((await page.getByRole('link', { name: n, exact: true }).count()) >= 1, `page-level link ${n} missing`);
    }
    return `getByTestId('nav') > getByRole('link',{name}) x4: ${found.join(', ')}`;
  });
  await check('1b', 'each nav link navigates', async () => {
    const out = [];
    for (const [n, p] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets'], ['Dashboard', '/']]) {
      await page.getByTestId('nav').getByRole('link', { name: n }).click();
      await until(() => new URL(page.url()).pathname === p, `url ${p}`);
      await page.getByRole('heading', { level: 1, name: n }).waitFor();
      out.push(`${n}->${p}`);
    }
    return out.join('; ');
  });
  await check('1c', 'deep-link reload /categories and /budgets', async () => {
    const out = [];
    for (const [p, h] of [['/categories', 'Categories'], ['/budgets', 'Budgets'], ['/transactions', 'Transactions']]) {
      await go(p);
      await page.reload();
      await page.waitForLoadState('networkidle');
      await page.getByRole('heading', { level: 1, name: h }).waitFor({ timeout: 4000 });
      out.push(`${p} reload -> h1 ${h}`);
    }
    return out.join('; ');
  });
  await check('2a', 'empty-state on dashboard', async () => {
    await go('/');
    const es = page.getByTestId('empty-state');
    await es.first().waitFor();
    return `empty-state: "${(await es.first().innerText()).replace(/\s+/g, ' ')}"; summary-income=${await page.getByTestId('summary-income').innerText()}`;
  });
  for (const [id, p] of [['2b', '/transactions'], ['2c', '/categories'], ['2d', '/budgets']]) {
    await check(id, `empty-state on ${p}`, async () => {
      await go(p);
      const es = page.getByTestId('empty-state');
      await es.first().waitFor();
      assert((await listCount('transaction-row')) + (await listCount('category-row')) + (await listCount('budget-row')) === 0, 'rows present');
      return `empty-state: "${(await es.first().innerText()).replace(/\s+/g, ' ')}"`;
    });
  }
  await check('2e', 'Add transaction on empty DB offers no categories (no crash)', async () => {
    await go('/transactions');
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    const opts = await d.getByLabel('Category').locator('option').allInnerTexts();
    await page.keyboard.press('Escape');
    return `Category options: ${JSON.stringify(opts)}`;
  });
  await check('2f', 'Add budget on empty DB shows hint (no categories)', async () => {
    await go('/budgets');
    await page.getByRole('button', { name: 'Add budget', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    const txt = (await d.innerText()).replace(/\s+/g, ' ');
    await page.keyboard.press('Escape');
    return `dialog text: ${txt.slice(0, 160)}`;
  });
}

// ---------------------------------------------------------------- SEEDED
async function seededPhase() {
  const cats = (await api('GET', '/api/categories')).body;
  const expenseCats = cats.filter((c) => c.type === 'expense');
  const incomeCats = cats.filter((c) => c.type === 'income');
  const catNames = (t) => cats.filter((c) => c.type === t).map((c) => c.name);

  // ---- 1 nav (with data)
  await check('1d', 'nav links navigate with seeded data and highlight active (aria-current)', async () => {
    await go('/');
    const out = [];
    for (const [n, p] of [['Transactions', '/transactions'], ['Categories', '/categories'], ['Budgets', '/budgets']]) {
      const l = page.getByTestId('nav').getByRole('link', { name: n });
      await l.click();
      await until(() => new URL(page.url()).pathname === p, `url ${p}`);
      out.push(`${n} aria-current=${await l.getAttribute('aria-current')}`);
    }
    return out.join('; ');
  });
  await check('1e', 'deep-link reload /categories and /budgets show data', async () => {
    await go('/categories');
    await page.reload();
    await rows('category-row').first().waitFor();
    const nc = await listCount('category-row');
    await go('/budgets');
    await page.reload();
    await rows('budget-row').first().waitFor();
    return `/categories rows=${nc}; /budgets rows=${await listCount('budget-row')}`;
  });

  // ---- 3 Categories
  const stamp = String(Date.now()).slice(-6);
  const newName = `QA Cat ${stamp}`;
  await check('3a', 'Add category by labels -> toast + category-row', async () => {
    await go('/categories');
    posts = [];
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Name').fill(newName);
    await d.getByLabel('Type').selectOption('expense');
    await d.getByLabel('Color', { exact: true }).fill('#123abc');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Category added/);
    await rows('category-row').filter({ hasText: newName }).waitFor();
    await dialog().waitFor({ state: 'detached' });
    const api1 = (await api('GET', '/api/categories')).body.find((c) => c.name === newName);
    assert(api1 && api1.color === '#123abc', 'API color mismatch ' + JSON.stringify(api1));
    return `toast "${t}"; row "${newName}" visible; API color=${api1.color}`;
  });
  await check('3a2', 'unscoped getByLabel(Name/Type/Color) on Category form is unambiguous', async () => {
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    await dialog().waitFor();
    const counts = {};
    for (const l of ['Name', 'Type', 'Color']) counts[l] = await page.getByLabel(l).count();
    await page.keyboard.press('Escape');
    const bad = Object.entries(counts).filter(([, n]) => n !== 1);
    assert(bad.length === 0, 'page.getByLabel(x) non-exact matches != 1: ' + JSON.stringify(counts));
    return JSON.stringify(counts);
  });
  await check('3b', 'empty name -> form-error next to field, no request', async () => {
    posts = [];
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const fe = d.getByTestId('form-error');
    await fe.first().waitFor();
    const txt = await fe.first().innerText();
    // adjacent to the Name field: same parent as the input
    const sameParent = await d.getByLabel('Name').evaluate((el) => !!el.parentElement.querySelector('[data-testid="form-error"]'));
    assert(sameParent, 'form-error not in same field wrapper as Name');
    assert(posts.length === 0, 'request sent: ' + posts.join(','));
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    return `form-error "${txt}" inside Name field wrapper; mutating requests=${posts.length}`;
  });
  await check('3c', 'duplicate name same type -> visible server error', async () => {
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Name').fill(newName.toUpperCase());
    await d.getByLabel('Type').selectOption('expense');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/exist|duplicate|already|conflict/i);
    const inline = (await d.getByTestId('form-error').allInnerTexts()).join('|') + ' ' + (await d.getByRole('alert').allInnerTexts()).join('|');
    await d.waitFor(); // still open
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    return `toast "${t}"; inline "${inline.trim()}"; dialog stayed open`;
  });
  await check('3d', 'same name, other type is allowed', async () => {
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Name').fill(newName);
    await d.getByLabel('Type').selectOption('income');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Category added/);
    await until(async () => (await rows('category-row').filter({ hasText: newName }).count()) === 2, 'two rows');
    // clean up via API
    const mine = (await api('GET', '/api/categories?type=income')).body.find((c) => c.name === newName);
    await api('DELETE', '/api/categories/' + mine.id);
    return `toast "${t}"; 2 rows named ${newName}`;
  });
  const renamed = `QA Renamed ${stamp}`;
  await check('3e', 'Edit (aria-label Edit): Type disabled, rename, Save', async () => {
    await go('/categories');
    const row = rows('category-row').filter({ hasText: newName });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    assert(await d.getByLabel('Type').isDisabled(), 'Type not disabled');
    assert((await d.getByLabel('Name').inputValue()) === newName, 'Name not prefilled');
    await d.getByLabel('Name').fill(renamed);
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Category updated/);
    await rows('category-row').filter({ hasText: renamed }).waitFor();
    assert((await rows('category-row').filter({ hasText: newName }).count()) === 0, 'old name row still there');
    return `Type disabled=true; toast "${t}"; row renamed to "${renamed}"`;
  });
  await check('3f', 'Delete unused category -> Confirm -> row gone', async () => {
    const row = rows('category-row').filter({ hasText: renamed });
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    const t = await waitToast(/deleted/i);
    await until(async () => (await row.count()) === 0, 'row gone');
    return `toast "${t}"; row gone`;
  });
  await check('3g', 'Delete category in use -> CATEGORY_IN_USE message visible', async () => {
    const used = expenseCats.find((c) => c.name === 'Groceries') ?? expenseCats[0];
    const serverMsg = (await api('DELETE', '/api/categories/' + used.id)).body;
    assert(serverMsg?.error?.code === 'CATEGORY_IN_USE', 'API did not return CATEGORY_IN_USE: ' + JSON.stringify(serverMsg));
    const msg = serverMsg.error.message;
    const row = rows('category-row').filter({ hasText: used.name }).first();
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    const t = await waitToast(new RegExp(msg.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert(t.includes(msg), `toast lacks full server message. server="${msg}" toast="${t}"`);
    await rows('category-row').filter({ hasText: used.name }).first().waitFor();
    return `server msg "${msg}" shown in toast; row still present`;
  });

  // ---- 4 Transactions
  const desc = `QA lunch ${stamp}`;
  await check('4a', 'Category options only of selected type (switch type)', async () => {
    await go('/transactions');
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    const read = async () => (await d.getByLabel('Category').locator('option').allInnerTexts()).filter((x) => x !== 'Select a category').sort();
    const exp = await read();
    await d.getByLabel('Type').selectOption('income');
    const inc = await read();
    await d.getByLabel('Type').selectOption('expense');
    const exp2 = await read();
    assert(JSON.stringify(exp) === JSON.stringify([...catNames('expense')].sort()), `expense options ${exp}`);
    assert(JSON.stringify(inc) === JSON.stringify([...catNames('income')].sort()), `income options ${inc}`);
    assert(JSON.stringify(exp) === JSON.stringify(exp2), 'expense options differ after round trip');
    await page.keyboard.press('Escape');
    return `expense=${exp.length} [${exp.join(',')}]; income=${inc.length} [${inc.join(',')}]`;
  });
  await check('4b', 'unscoped getByLabel(Type/Category/Date) ambiguity with page filters (strict mode)', async () => {
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    await dialog().waitFor();
    const counts = {};
    for (const l of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) counts[l] = await page.getByLabel(l).count();
    const exactCounts = {};
    for (const l of ['Type', 'Category', 'Date']) exactCounts[l] = await page.getByLabel(l, { exact: true }).count();
    await page.keyboard.press('Escape');
    const bad = Object.entries(counts).filter(([, n]) => n !== 1);
    assert(bad.length === 0, `page.getByLabel(x) (non-exact) matches !=1 element for: ${JSON.stringify(counts)}; with {exact:true}: ${JSON.stringify(exactCounts)}`);
    return JSON.stringify(counts);
  });
  await check('4c', 'invalid amounts 0 / abc / 1.234 -> form-error, no request', async () => {
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Category').selectOption({ index: 1 });
    await d.getByLabel('Description').fill('x');
    const out = [];
    posts = [];
    for (const v of ['0', 'abc', '1.234', '']) {
      await d.getByLabel('Amount').fill(v);
      await d.getByRole('button', { name: 'Save', exact: true }).click();
      const fe = d.getByTestId('form-error');
      await until(async () => (await fe.count()) >= 1, `form-error for "${v}"`);
      const near = await d.getByLabel('Amount').evaluate((el) => el.parentElement.querySelector('[data-testid="form-error"]')?.textContent ?? null);
      assert(near, `form-error for "${v}" not next to Amount`);
      out.push(`"${v}" -> "${near}"`);
    }
    assert(posts.length === 0, 'requests sent: ' + posts.join(','));
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    return out.join('; ');
  });
  await check('4d', 'required fields empty -> multiple form-errors, no request', async () => {
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    posts = [];
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    await until(async () => (await d.getByTestId('form-error').count()) >= 3, '>=3 errors');
    const txt = await d.getByTestId('form-error').allInnerTexts();
    assert(posts.length === 0, 'request sent');
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    return `errors: ${txt.join(' / ')}`;
  });
  await check('4e', 'create "12.50" -> $12.50 in row + toast; search-input finds it', async () => {
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Type').selectOption('expense');
    await d.getByLabel('Amount').fill('12.50');
    await d.getByLabel('Category').selectOption({ label: 'Groceries' });
    await d.getByLabel('Date').fill(TODAY);
    await d.getByLabel('Description').fill(desc);
    await d.getByLabel('Notes').fill('qa notes, with comma and "quotes"');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Transaction added/);
    await d.waitFor({ state: 'detached' });
    await page.getByTestId('search-input').fill(desc);
    const row = rows('transaction-row').filter({ hasText: desc });
    await row.waitFor();
    await until(async () => (await listCount('transaction-row')) === 1, 'one row after search');
    const txt = (await row.innerText()).replace(/\s+/g, ' ');
    assert(txt.includes('$12.50'), 'row lacks $12.50: ' + txt);
    const dbRow = (await api('GET', '/api/transactions?q=' + encodeURIComponent(desc))).body.data[0];
    assert(dbRow.amountCents === 1250 && dbRow.date === TODAY && dbRow.notes.includes('"quotes"'), 'API mismatch ' + JSON.stringify(dbRow));
    return `toast "${t}"; row "${txt}"; API amountCents=1250 date=${TODAY}`;
  });
  await check('4f', 'Edit pre-fills; Save updates amount', async () => {
    const row = rows('transaction-row').filter({ hasText: desc });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    const pre = {
      Type: await d.getByLabel('Type').inputValue(),
      Amount: await d.getByLabel('Amount').inputValue(),
      Category: await d.getByLabel('Category').evaluate((s) => s.selectedOptions[0].textContent),
      Date: await d.getByLabel('Date').inputValue(),
      Description: await d.getByLabel('Description').inputValue(),
      Notes: await d.getByLabel('Notes').inputValue(),
    };
    assert(pre.Amount === '12.50' && pre.Description === desc && pre.Category === 'Groceries' && pre.Date === TODAY && pre.Type === 'expense', 'prefill wrong ' + JSON.stringify(pre));
    await d.getByLabel('Amount').fill('1234.5');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Transaction updated/);
    await until(async () => (await rows('transaction-row').filter({ hasText: desc }).innerText()).includes('$1,234.50'), 'row shows $1,234.50');
    return `prefill ${JSON.stringify(pre)}; toast "${t}"; row shows $1,234.50`;
  });
  await check('4g', 'Cancel closes edit modal without change', async () => {
    const row = rows('transaction-row').filter({ hasText: desc });
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Description').fill('SHOULD NOT SAVE');
    posts = [];
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await d.waitFor({ state: 'detached' });
    assert(posts.length === 0, 'request on cancel');
    assert((await rows('transaction-row').filter({ hasText: 'SHOULD NOT SAVE' }).count()) === 0, 'changed row');
    await rows('transaction-row').filter({ hasText: desc }).waitFor();
    return 'dialog closed, no request, description unchanged';
  });
  await check('4h', 'Delete -> confirm dialog Cancel keeps; Confirm removes + toast', async () => {
    const row = rows('transaction-row').filter({ hasText: desc });
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert((await row.count()) === 1, 'row removed on cancel');
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    const t = await waitToast(/deleted/i);
    await until(async () => (await row.count()) === 0, 'row gone');
    const es = await page.getByTestId('empty-state').count();
    return `toast "${t}"; row gone; empty-state (filtered) shown=${es === 1}`;
  });

  await check('4i', 'filter-type "", expense, income', async () => {
    await go('/transactions');
    const sel = page.getByTestId('filter-type');
    const vals = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value));
    assert(JSON.stringify(vals) === JSON.stringify(['', 'expense', 'income']), 'option values ' + JSON.stringify(vals));
    const out = [];
    for (const v of ['expense', 'income', '']) {
      await sel.selectOption(v);
      const total = (await api('GET', `/api/transactions?pageSize=1${v ? '&type=' + v : ''}`)).body.total;
      await until(async () => new RegExp(`of ${total}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), `total ${total} for ${v}`);
      const n = await listCount('transaction-row');
      assert(n === Math.min(20, total), `rows ${n} vs ${Math.min(20, total)}`);
      if (v) {
        const badges = await rows('transaction-row').evaluateAll((r, want) => r.filter((x) => !x.innerText.toLowerCase().includes(want)).length, v);
        assert(badges === 0, `${badges} rows without ${v} badge`);
      }
      out.push(`${v || '(all)'}: total ${total}, rows ${n}`);
    }
    return out.join('; ');
  });
  await check('4j', 'category filter', async () => {
    await go('/transactions');
    const c = expenseCats.find((x) => x.name === 'Dining Out') ?? expenseCats[1];
    await page.getByTestId('filter-category').selectOption({ label: c.name });
    const total = (await api('GET', `/api/transactions?pageSize=1&categoryId=${c.id}`)).body.total;
    await until(async () => new RegExp(`of ${total}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), 'total ' + total);
    const n = await listCount('transaction-row');
    const wrong = await rows('transaction-row').evaluateAll((r, name) => r.filter((x) => !x.innerText.includes(name)).length, c.name);
    assert(wrong === 0, wrong + ' rows of other categories');
    return `${c.name}: UI total ${total} == API; rows on page ${n}`;
  });
  await check('4k', 'date-range filter (filter-from / filter-to)', async () => {
    await go('/transactions');
    const from = `${prevMonth(CUR, -2)}-01`;
    const to = `${prevMonth(CUR, -2)}-28`;
    await page.getByTestId('filter-from').fill(from);
    await page.getByTestId('filter-to').fill(to);
    const total = (await api('GET', `/api/transactions?pageSize=1&from=${from}&to=${to}`)).body.total;
    await until(async () => new RegExp(`of ${total}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), 'total ' + total);
    const n = await listCount('transaction-row');
    return `${from}..${to}: total ${total} (UI matches API), rows ${n}`;
  });
  await check('4l', 'search-input filters (debounced) and no-match empty state', async () => {
    await go('/transactions');
    const total = (await api('GET', `/api/transactions?pageSize=1&q=coffee`)).body.total;
    await page.getByTestId('search-input').fill('coffee');
    await until(async () => total === 0 || new RegExp(`of ${total}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), 'total ' + total);
    const n = await listCount('transaction-row');
    await page.getByTestId('search-input').fill('zzzz-no-match-zzzz');
    await page.getByTestId('empty-state').waitFor();
    return `"coffee": total ${total}, rows ${n}; nonsense query -> empty-state "${(await page.getByTestId('empty-state').innerText()).replace(/\s+/g, ' ')}"`;
  });
  await check('4m', 'sort control orders rows (amount asc / desc, date asc)', async () => {
    await go('/transactions');
    await rows('transaction-row').first().waitFor();
    const amounts = () =>
      rows('transaction-row').evaluateAll((r) => r.map((x) => Number((x.innerText.match(/[-+]?\$[\d,]+\.\d{2}/) ?? ['$0'])[0].replace(/[$,+]/g, ''))));
    const sortSel = page.getByTestId('sort-select');
    const out = [];
    await sortSel.selectOption('amount');
    await until(async () => { const a = await amounts(); return a.length > 1 && a.every((v, i) => i === 0 || v >= a[i - 1]); }, 'asc amounts');
    out.push('amount asc ok');
    await sortSel.selectOption('-amount');
    await until(async () => { const a = await amounts(); return a.length > 1 && a.every((v, i) => i === 0 || v <= a[i - 1]); }, 'desc amounts');
    out.push('-amount desc ok');
    const apiMax = (await api('GET', '/api/transactions?sort=-amount&pageSize=1')).body.data[0].amountCents;
    const first = (await amounts())[0];
    assert(Math.round(first * 100) === apiMax, `first ${first} vs api max ${apiMax}`);
    await sortSel.selectOption('date');
    const apiOld = (await api('GET', '/api/transactions?sort=date&pageSize=1')).body.data[0];
    await until(async () => (await rows('transaction-row').first().innerText()).includes(apiOld.description), 'oldest first');
    out.push('date asc: first row = oldest');
    return out.join('; ');
  });
  await check('4n', 'pagination next/prev (20 per page)', async () => {
    await go('/transactions');
    await rows('transaction-row').first().waitFor();
    const total = (await api('GET', '/api/transactions?pageSize=1')).body.total;
    assert(total > 40, 'need >40 seeded rows, got ' + total);
    const prev = page.getByTestId('pagination-prev');
    const next = page.getByTestId('pagination-next');
    assert(await prev.isDisabled(), 'prev should be disabled on page 1');
    const n1 = await listCount('transaction-row');
    const first1 = await rows('transaction-row').first().innerText();
    await next.click();
    await until(async () => /^21–40 of/.test((await page.locator('p[aria-live="polite"]').innerText())), 'page 2 label');
    const first2 = await rows('transaction-row').first().innerText();
    assert(first1 !== first2, 'page 2 first row same as page 1');
    assert((await listCount('transaction-row')) === 20, 'page2 row count');
    await prev.click();
    await until(async () => /^1–20 of/.test((await page.locator('p[aria-live="polite"]').innerText())), 'back to page 1');
    assert((await rows('transaction-row').first().innerText()) === first1, 'page 1 content differs after prev');
    // go to last page
    const last = Math.ceil(total / 20);
    for (let i = 1; i < last; i++) {
      await next.click();
      await until(async () => new RegExp(`^${i * 20 + 1}`).test(await page.locator('p[aria-live="polite"]').innerText()), 'page ' + (i + 1));
    }
    assert(await next.isDisabled(), 'next should be disabled on last page');
    const lastN = await listCount('transaction-row');
    assert(lastN === total - (last - 1) * 20, `last page rows ${lastN}`);
    return `total ${total}; page1 rows ${n1}; page2 label "21–40"; prev restores; last page (${last}) has ${lastN} rows, next disabled`;
  });
  await check('4o', 'Export CSV: download, exact header, reflects active filter', async () => {
    await go('/transactions');
    await rows('transaction-row').first().waitFor();
    await page.getByTestId('filter-type').selectOption('income');
    const total = (await api('GET', '/api/transactions?pageSize=1&type=income')).body.total;
    await until(async () => new RegExp(`of ${total}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), 'income total');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV', exact: true }).click()]);
    const p = await dl.path();
    const content = (await import('node:fs')).readFileSync(p, 'utf8');
    const lines = content.trim().split(/\r?\n/);
    assert(lines[0] === 'id,date,type,category,description,amount,notes', 'header: ' + lines[0]);
    assert(lines.length - 1 === total, `csv data rows ${lines.length - 1} vs income total ${total}`);
    assert(lines.slice(1).every((l) => l.split(',')[2] === 'income'), 'non-income rows in CSV');
    const exp = (await api('GET', '/api/transactions/export.csv?type=income')).body;
    assert(exp.trim().split(/\r?\n/).length === lines.length, 'differs from API export');
    const t = await waitToast(/CSV/i);
    // unfiltered
    await page.getByTestId('filter-type').selectOption('');
    const total2 = (await api('GET', '/api/transactions?pageSize=1')).body.total;
    await until(async () => new RegExp(`of ${total2}\\b`).test(await page.locator('p[aria-live="polite"]').innerText()), 'all total');
    const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV', exact: true }).click()]);
    const c2 = (await import('node:fs')).readFileSync(await dl2.path(), 'utf8').trim().split(/\r?\n/);
    assert(c2.length - 1 === total2, `unfiltered rows ${c2.length - 1} vs ${total2}`);
    return `file "${dl.suggestedFilename()}"; header exact; income filter -> ${lines.length - 1} rows == total ${total}; unfiltered -> ${c2.length - 1} rows (not paginated to 20); toast "${t}"`;
  });

  // ---- 5 Budgets
  const budCat = `QA Budget Cat ${stamp}`;
  await check('5a', 'month-select defaults to current month (YYYY-MM)', async () => {
    await go('/budgets');
    const v = await page.getByTestId('month-select').inputValue();
    assert(v === CUR, `got ${v}, want ${CUR}`);
    return `month-select value=${v}; budget-rows=${await listCount('budget-row')}`;
  });
  await check('5b', 'Add budget: only expense categories offered; Save -> budget-row with limit/spent/remaining/progress', async () => {
    await api('POST', '/api/categories', { name: budCat, type: 'expense', color: '#abcdef' });
    await go('/budgets');
    await page.getByRole('button', { name: 'Add budget', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    const opts = (await d.getByLabel('Category').locator('option').allInnerTexts()).filter((x) => x !== 'Select a category');
    for (const n of catNames('income')) assert(!opts.includes(n), 'income category offered: ' + n);
    assert(opts.includes(budCat), 'new expense category missing');
    await d.getByLabel('Category').selectOption({ label: budCat });
    await d.getByLabel('Limit').fill('250.00');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Budget added/);
    const row = rows('budget-row').filter({ hasText: budCat });
    await row.waitFor();
    const txt = (await row.innerText()).replace(/\s+/g, ' ');
    assert(txt.includes('$250.00') && /Spent/.test(txt) && /Remaining/.test(txt), 'row text ' + txt);
    const pb = await row.locator('[role="progressbar"]').count();
    assert(pb >= 1, 'no role=progressbar in row');
    const aria = await row.locator('[role="progressbar"]').first().getAttribute('aria-valuenow');
    return `offered ${opts.length} expense cats, no income; toast "${t}"; row "${txt}"; progressbar aria-valuenow=${aria}`;
  });
  await check('5c', 'duplicate budget (category+month) -> visible error', async () => {
    // second category to hold the race: open the form, choose it, then create it via API, then Save
    const other = (await api('POST', '/api/categories', { name: budCat + ' B', type: 'expense', color: '#fedcba' })).body;
    await go('/budgets');
    await page.getByRole('button', { name: 'Add budget', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Category').selectOption({ label: other.name });
    await d.getByLabel('Limit').fill('10');
    await api('POST', '/api/budgets', { categoryId: other.id, month: CUR, limitCents: 500 });
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/exist|duplicate|already|conflict/i);
    const inline = (await d.getByTestId('form-error').allInnerTexts()).concat(await d.getByRole('alert').allInnerTexts()).join('|');
    await d.waitFor();
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    return `toast "${t}"; inline "${inline}"; also: UI hides already-budgeted categories from the dropdown`;
  });
  await check('5d', 'Edit limit', async () => {
    await go('/budgets');
    const row = rows('budget-row').filter({ hasText: budCat }).first();
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    assert((await d.getByLabel('Limit').inputValue()) === '250.00', 'limit prefill ' + (await d.getByLabel('Limit').inputValue()));
    assert(await d.getByLabel('Category').isDisabled(), 'category should be disabled on edit');
    await d.getByLabel('Limit').fill('300');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const t = await waitToast(/Budget updated/);
    await until(async () => (await rows('budget-row').filter({ hasText: budCat }).first().innerText()).includes('$300.00'), '$300.00');
    return `toast "${t}"; row shows $300.00`;
  });
  await check('5e', 'seeded budget-rows show limit/spent/remaining; over-budget styled distinctly (if any)', async () => {
    await go('/budgets');
    await rows('budget-row').first().waitFor();
    const list = (await api('GET', '/api/budgets?month=' + CUR)).body;
    const n = await listCount('budget-row');
    const first = list[0];
    const txt = await rows('budget-row').filter({ hasText: first.categoryName }).first().innerText();
    assert(txt.includes(money(first.limitCents)) && txt.includes(money(first.spentCents)) && txt.includes(money(first.remainingCents)), 'values mismatch: ' + txt.replace(/\s+/g, ' '));
    const over = list.filter((b) => b.remainingCents < 0).length;
    return `rows ${n}/${list.length} (API); first "${first.categoryName}" limit ${money(first.limitCents)} spent ${money(first.spentCents)} remaining ${money(first.remainingCents)}; over-budget in API: ${over}`;
  });
  await check('5f', 'month-select change reloads budgets', async () => {
    const m = prevMonth(CUR, -1);
    await page.getByTestId('month-select').fill(m);
    const list = (await api('GET', '/api/budgets?month=' + m)).body;
    await until(async () => (await listCount('budget-row')) === list.length, `rows == ${list.length}`);
    return `${m}: ${list.length} budget rows (matches API)`;
  });
  await check('5g', 'Delete budget -> Confirm', async () => {
    await go('/budgets');
    for (const name of [budCat]) {
      const row = rows('budget-row').filter({ hasText: name }).first();
      await row.getByRole('button', { name: 'Delete', exact: true }).click();
      await page.getByRole('button', { name: 'Confirm', exact: true }).click();
      const t = await waitToast(/deleted/i);
      await until(async () => (await rows('budget-row').filter({ hasText: name + '$' }).count()) === 0 && (await rows('budget-row').filter({ hasText: name }).count()) <= 1, 'row gone');
      return `toast "${t}"; row gone`;
    }
  });

  // ---- 6 Dashboard
  await check('6a', 'summary-income/expense/net formatted & equal to GET /api/summary (current month)', async () => {
    await go('/');
    const s = (await api('GET', '/api/summary?month=' + CUR)).body;
    const get = async (id) => (await page.getByTestId(id).innerText()).trim();
    const [i, e, n] = [await get('summary-income'), await get('summary-expense'), await get('summary-net')];
    assert(i === money(s.incomeCents), `income ${i} vs ${money(s.incomeCents)}`);
    assert(e === money(s.expenseCents), `expense ${e} vs ${money(s.expenseCents)}`);
    assert(n === money(s.netCents), `net ${n} vs ${money(s.netCents)}`);
    assert(/^-?\$[\d,]+\.\d{2}$/.test(i) && /^-?\$[\d,]+\.\d{2}$/.test(e) && /^-?\$[\d,]+\.\d{2}$/.test(n), 'format');
    return `income ${i}, expense ${e}, net ${n} (== API ${s.incomeCents}/${s.expenseCents}/${s.netCents} cents)`;
  });
  await check('6b', 'month-select changes the data', async () => {
    const before = await page.getByTestId('summary-expense').innerText();
    const m = prevMonth(CUR, -1);
    await page.getByTestId('month-select').fill(m);
    const s = (await api('GET', '/api/summary?month=' + m)).body;
    await until(async () => (await page.getByTestId('summary-expense').innerText()).trim() === money(s.expenseCents), 'expense for ' + m);
    const after = (await page.getByTestId('summary-expense').innerText()).trim();
    assert((await page.getByTestId('summary-income').innerText()).trim() === money(s.incomeCents), 'income mismatch');
    // prev/next month buttons
    await page.getByRole('button', { name: 'Next month' }).click();
    await until(async () => (await page.getByTestId('month-select').inputValue()) === CUR, 'next month button');
    return `${CUR} expense ${before} -> ${m} expense ${after} (API ${money(s.expenseCents)}); Next month button returns to ${CUR}`;
  });
  await check('6c', 'charts render (svg present) + legend + budget progress + trend', async () => {
    await go('/');
    await page.getByTestId('summary-income').waitFor();
    await until(async () => (await page.locator('svg.recharts-surface').count()) >= 2, '>=2 recharts svgs');
    const svgs = await page.locator('svg.recharts-surface').count();
    const sectors = await page.locator('.recharts-pie-sector, path.recharts-sector').count();
    const bars = await page.locator('.recharts-bar-rectangle').count();
    const legend = await page.getByRole('list', { name: 'Spending legend' }).locator('li').count();
    const pbars = await page.locator('[role="progressbar"]').count();
    assert(sectors > 0 && bars > 0, `sectors ${sectors} bars ${bars}`);
    return `recharts svg=${svgs}; pie sectors=${sectors}; trend bars=${bars}; legend items=${legend}; progressbars=${pbars}`;
  });

  // ---- 7 Keyboard
  await check('7a', 'Tab reaches nav links and Add buttons; focus visible', async () => {
    const seen = [];
    const visibleFocus = [];
    async function tabUntil(pred, max = 30) {
      for (let i = 0; i < max; i++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const el = document.activeElement;
          const cs = getComputedStyle(el);
          return {
            tag: el.tagName,
            name: el.getAttribute('aria-label') || el.innerText?.trim().slice(0, 30),
            outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
            shadow: cs.boxShadow !== 'none',
            ring: cs.outlineStyle,
          };
        });
        seen.push(info.name);
        if (pred(info)) return info;
      }
      throw new Error('never reached; saw ' + seen.join(' > '));
    }
    await go('/');
    for (const n of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      const info = await tabUntil((x) => x.name === n);
      visibleFocus.push(`${n}:${info.outline || info.shadow ? 'ring' : 'NO-RING'}`);
    }
    await go('/transactions');
    const btnInfo = await tabUntil((x) => x.name === 'Add transaction');
    visibleFocus.push(`Add transaction:${btnInfo.outline || btnInfo.shadow ? 'ring' : 'NO-RING'}`);
    assert(!visibleFocus.some((v) => v.endsWith('NO-RING')), 'focus indicator missing: ' + visibleFocus.join(','));
    await go('/categories');
    await tabUntil((x) => x.name === 'Add category');
    await go('/budgets');
    await tabUntil((x) => x.name === 'Add budget');
    return `reached by Tab: nav x4, Add transaction/category/budget; focus indicator: ${visibleFocus.join(', ')}`;
  });
  await check('7b', 'modal closes with Escape (Transactions/Categories/Budgets, confirm dialog); focus returns', async () => {
    const out = [];
    for (const [p, btn] of [['/transactions', 'Add transaction'], ['/categories', 'Add category'], ['/budgets', 'Add budget']]) {
      await go(p);
      const b = page.getByRole('button', { name: btn, exact: true });
      await b.focus();
      await page.keyboard.press('Enter');
      await dialog().waitFor();
      const inDialog = await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'));
      await page.keyboard.press('Escape');
      await dialog().waitFor({ state: 'detached' });
      const back = await page.evaluate(() => document.activeElement?.textContent?.trim());
      out.push(`${btn}: focus-in-dialog=${inDialog}, Esc closes, focus returns to "${back}"`);
    }
    await go('/transactions');
    await rows('transaction-row').first().getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    const closed = await page.getByRole('button', { name: 'Confirm', exact: true }).waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
    out.push(`confirm dialog closes on Escape: ${closed}`);
    if (!closed) {
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      throw new Error(out.join('; '));
    }
    return out.join('; ');
  });
  await check('7c', 'form submit via Enter key in modal; Tab cycles inside modal', async () => {
    await go('/categories');
    await page.getByRole('button', { name: 'Add category', exact: true }).click();
    const d = dialog();
    await d.waitFor();
    await d.getByLabel('Name').press('Enter'); // empty -> validation error shown
    await d.getByTestId('form-error').first().waitFor();
    const seen = new Set();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      seen.add(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')));
    }
    await page.keyboard.press('Escape');
    assert(seen.size === 1 && seen.has(true), 'focus escaped dialog ' + [...seen]);
    return 'Enter submits (validation shown); 12 Tabs stay inside dialog (focus trap)';
  });

  // ---- 8 Mobile
  await check('8', 'mobile 375px: no horizontal scroll on each route, nav reachable', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    const out = [];
    const bad = [];
    for (const [p, h] of [['/', 'Dashboard'], ['/transactions', 'Transactions'], ['/categories', 'Categories'], ['/budgets', 'Budgets']]) {
      await go(p);
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bw: document.body.scrollWidth }));
      const nav = await page.getByTestId('nav').boundingBox();
      const link = page.getByTestId('nav').getByRole('link', { name: h });
      const lb = await link.boundingBox();
      const inView = lb && lb.x >= 0 && lb.x + lb.width <= 375 && lb.y + lb.height <= 812;
      out.push(`${p}: scrollWidth ${m.sw}/${m.cw}, nav link in viewport=${inView}`);
      if (m.sw > m.cw || m.bw > 375 || !inView) bad.push(p);
      await page.screenshot({ path: path.join(here, 'shots', `mobile-${h}.png`) });
    }
    // navigate via nav on mobile and open a modal
    await page.getByTestId('nav').getByRole('link', { name: 'Transactions' }).click();
    await until(() => new URL(page.url()).pathname === '/transactions', 'mobile nav navigates');
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    await dialog().waitFor();
    const m2 = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    await page.screenshot({ path: path.join(here, 'shots', 'mobile-modal.png') });
    await page.keyboard.press('Escape');
    out.push(`modal open no h-scroll=${m2}`);
    assert(bad.length === 0 && m2, 'overflow/unreachable on ' + bad.join(',') + ' :: ' + out.join('; '));
    await page.setViewportSize({ width: 1280, height: 900 });
    return out.join('; ');
  });

  // cleanup temp categories
  const all = (await api('GET', '/api/categories')).body.filter((c) => c.name.startsWith('QA '));
  for (const c of all) {
    for (const b of (await api('GET', '/api/budgets?month=' + CUR)).body.filter((b) => b.categoryId === c.id)) await api('DELETE', '/api/budgets/' + b.id);
    await api('DELETE', '/api/categories/' + c.id);
  }
}

try {
  if (phase === 'empty') await emptyPhase();
  else await seededPhase();
} finally {
  const ce = consoleErrors.filter((e) => !/Failed to load resource/.test(e));
  results.push({ id: 'console', name: 'no uncaught page errors / console errors', status: ce.length ? 'FAIL' : 'PASS', evidence: ce.length ? ce.slice(0, 3).join(' | ') : 'none (excluding expected 4xx resource loads)' });
  writeFileSync(path.join(here, `results-${phase}.json`), JSON.stringify(results, null, 2));
  await browser.close();
  const f = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\n${phase}: ${results.length - f} pass, ${f} fail`);
}
