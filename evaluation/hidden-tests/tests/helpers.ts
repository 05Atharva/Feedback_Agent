import { expect, type APIRequestContext, type APIResponse, type Locator, type Page } from '@playwright/test';

/* ---------- generic ---------- */

export const rnd = (n = 6) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, '0');

/** YYYY-MM for current month + offset (UTC). */
export function ym(offset = 0): string {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** A random far-future year so API tests never collide with each other or with UI tests. */
export const uniqueYear = () => 2200 + Math.floor(Math.random() * 700);

/* ---------- API helpers ---------- */

export type Cat = { id: number; name: string; type: 'expense' | 'income'; color: string };
export type Tx = {
  id: number; type: 'expense' | 'income'; amountCents: number; categoryId: number;
  date: string; description: string; notes: string | null;
};

export async function createCategory(request: APIRequestContext, data: Partial<Cat> = {}): Promise<Cat> {
  const res = await request.post('/api/categories', {
    data: { name: `Cat ${rnd()}`, type: 'expense', color: '#123abc', ...data },
  });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

export async function createTx(request: APIRequestContext, data: Partial<Tx> & { categoryId: number }): Promise<Tx> {
  const res = await request.post('/api/transactions', {
    data: { type: 'expense', amountCents: 1000, date: '2300-01-15', description: `Tx ${rnd()}`, ...data },
  });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

export async function createBudget(
  request: APIRequestContext,
  data: { categoryId: number; month: string; limitCents: number },
) {
  const res = await request.post('/api/budgets', { data });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

/** Asserts the spec's error envelope. `field` must appear in details (exact, or as last path segment). */
export async function expectError(res: APIResponse, status: number, code: string, field?: string) {
  const text = await res.text();
  expect(res.status(), text).toBe(status);
  let body: any;
  try { body = JSON.parse(text); } catch { throw new Error(`error body is not JSON: ${text.slice(0, 200)}`); }
  expect(body?.error?.code, text).toBe(code);
  expect(typeof body?.error?.message, text).toBe('string');
  expect(text).not.toMatch(/\n\s+at\s+\S+\s+\(/); // no stack traces
  if (status === 400) {
    expect(Array.isArray(body.error.details) && body.error.details.length > 0, text).toBe(true);
  }
  if (field) {
    const fields: string[] = (body.error.details ?? []).map((d: any) =>
      Array.isArray(d.field) ? d.field.join('.') : String(d.field ?? ''));
    const hit = fields.some((f) => f === field || f.endsWith(`.${field}`));
    expect(hit, `expected details to mention "${field}", got ${JSON.stringify(fields)}`).toBe(true);
  }
  return body;
}

/* ---------- UI helpers (tolerant of reasonable implementation variants) ---------- */

export async function go(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle').catch(() => {});
}

/** The form/dialog that contains a field labelled `label`. Falls back to dialog, then page. */
export async function formWith(page: Page, label: string): Promise<Locator> {
  const field = page.getByLabel(label, { exact: true });
  await expect(field.first()).toBeVisible();
  const form = page.locator('form').filter({ has: field });
  if (await form.count()) return form.last();
  const dialog = page.getByRole('dialog').filter({ has: field });
  if (await dialog.count()) return dialog.last();
  return page.locator('body');
}

export const field = (scope: Locator, label: string) => scope.getByLabel(label, { exact: true }).first();

/** Choose `wanted` (value or visible text, case-insensitive; substring allowed when `loose`) in a select/radio/segmented control labelled `label`. */
export async function choose(scope: Locator, label: string, wanted: string, loose = false) {
  const el = scope.getByLabel(label, { exact: true }).first();
  const w = wanted.toLowerCase();
  if ((await el.count()) && (await el.evaluate((e) => e.tagName)) === 'SELECT') {
    // options may load async
    await expect
      .poll(async () => {
        const opts = await el.evaluate((s: HTMLSelectElement) => Array.from(s.options).map((o) => ({ v: o.value, t: o.text.trim() })));
        return opts.some((o) => o.v.toLowerCase() === w || o.t.toLowerCase() === w || (loose && o.t.toLowerCase().includes(w)));
      }, { message: `option "${wanted}" in ${label}` })
      .toBe(true);
    const opts = await el.evaluate((s: HTMLSelectElement) => Array.from(s.options).map((o) => ({ v: o.value, t: o.text.trim() })));
    const hit = opts.find((o) => o.v.toLowerCase() === w || o.t.toLowerCase() === w)
      ?? opts.find((o) => loose && o.t.toLowerCase().includes(w))!;
    await el.selectOption(hit.v);
    return;
  }
  const re = new RegExp(loose ? escapeRe(wanted) : `^\\s*${escapeRe(wanted)}\\s*$`, 'i');
  const radio = scope.getByRole('radio', { name: re });
  if (await radio.count()) { await radio.first().check(); return; }
  const btn = scope.getByRole('button', { name: re });
  if (await btn.count()) { await btn.first().click(); return; }
  // custom combobox
  if (await el.count()) {
    await el.click();
    await scope.page().getByRole('option', { name: re }).first().click();
    return;
  }
  throw new Error(`cannot choose "${wanted}" for "${label}"`);
}

/** Option texts of a select labelled `label` (empty array if not a select). */
export async function optionTexts(scope: Locator, label: string): Promise<string[]> {
  const el = scope.getByLabel(label, { exact: true }).first();
  if ((await el.evaluate((e) => e.tagName)) !== 'SELECT') {
    await el.click();
    const texts = await scope.page().getByRole('option').allInnerTexts();
    await scope.page().keyboard.press('Escape');
    return texts;
  }
  return el.evaluate((s: HTMLSelectElement) => Array.from(s.options).map((o) => o.text.trim()));
}

export async function setMonth(page: Page, month: string) {
  const el = page.getByTestId('month-select').first();
  await expect(el).toBeVisible();
  const tag = await el.evaluate((e) => e.tagName);
  if (tag === 'SELECT') await el.selectOption(month);
  else await el.fill(month);
  await page.waitForLoadState('networkidle').catch(() => {});
}

export const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });

/** Click a delete control and confirm, handling either an in-page Confirm button or a native confirm(). */
export async function deleteAndConfirm(page: Page, row: Locator) {
  const onDialog = (d: any) => d.accept().catch(() => {});
  page.once('dialog', onDialog);
  await row.getByRole('button', { name: 'Delete', exact: true }).first().click();
  const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
  try {
    await confirm.first().waitFor({ state: 'visible', timeout: 2_500 });
    await confirm.first().click();
  } catch { /* native dialog path */ }
  page.off('dialog', onDialog);
}

export async function search(page: Page, text: string) {
  const input = page.getByTestId('search-input').first();
  await input.fill(text);
  await input.press('Enter').catch(() => {});
  await page.waitForLoadState('networkidle').catch(() => {});
}

export const rows = (page: Page, testId: string, text?: string) =>
  text ? page.getByTestId(testId).filter({ hasText: text }) : page.getByTestId(testId);

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
