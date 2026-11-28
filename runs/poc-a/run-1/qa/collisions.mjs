#!/usr/bin/env node
// Locator-collision check (spec 5.7.1). Non-mutating: dialogs are opened and cancelled, nothing is saved.
// Usage: node runs/poc-a/run-1/qa/collisions.mjs <baseUrl>   (a server on a seeded DB)
// For every page, with no dialog, each dialog type, the confirm dialog and the mobile menu open:
//   getByLabel(text) must match at most one element (exactly one when the open form has that field),
//   getByRole('button', { name }) must match at most one element for the page-level and dialog buttons.
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, '../../../../tools/package.json'));
const { chromium } = require('playwright');

const BASE = (process.argv[2] ?? '').replace(/\/$/, '');
if (!BASE) {
  console.error('Usage: node collisions.mjs <baseUrl>');
  process.exit(2);
}

const LABELS = ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes', 'Name', 'Color', 'Limit'];
const BUTTONS = ['Add transaction', 'Add category', 'Add budget', 'Save', 'Cancel', 'Confirm', 'Export CSV'];

const scenarios = [
  { path: '/', open: null, fields: [] },
  { path: '/transactions', open: null, fields: [] },
  { path: '/transactions', open: 'Add transaction', fields: ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes'], buttons: ['Save', 'Cancel'] },
  { path: '/transactions', open: 'row:Edit', fields: ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes'], buttons: ['Save', 'Cancel'] },
  { path: '/transactions', open: 'row:Delete', fields: [], buttons: ['Confirm', 'Cancel'] },
  { path: '/categories', open: null, fields: [] },
  { path: '/categories', open: 'Add category', fields: ['Name', 'Type', 'Color'], buttons: ['Save', 'Cancel'] },
  { path: '/categories', open: 'row:Edit', fields: ['Name', 'Type', 'Color'], buttons: ['Save', 'Cancel'] },
  { path: '/categories', open: 'row:Delete', fields: [], buttons: ['Confirm', 'Cancel'] },
  { path: '/budgets', open: null, fields: [] },
  { path: '/budgets', open: 'Add budget', fields: ['Category', 'Limit'], buttons: ['Save', 'Cancel'] },
  { path: '/budgets', open: 'row:Edit', fields: ['Limit'], buttons: ['Save', 'Cancel'] },
  { path: '/budgets', open: 'row:Delete', fields: [], buttons: ['Confirm', 'Cancel'] },
];

const browser = await chromium.launch();
let failures = 0;
let checks = 0;

async function assertCounts(page, tag, fields, buttons) {
  for (const l of LABELS) {
    const n = await page.getByLabel(l).count();
    checks++;
    const want = fields.includes(l) ? 1 : null;
    if ((want === 1 && n !== 1) || n > 1) {
      failures++;
      console.log(`FAIL ${tag}: getByLabel('${l}') matched ${n}`);
    }
  }
  for (const b of BUTTONS) {
    const n = await page.getByRole('button', { name: b }).count();
    checks++;
    const required = buttons.includes(b);
    if (n > 1 || (required && n !== 1)) {
      failures++;
      console.log(`FAIL ${tag}: getByRole('button', { name: '${b}' }) matched ${n}`);
    }
  }
}

for (const mobile of [false, true]) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const s of scenarios) {
    const tag = `${mobile ? 'mobile' : 'desktop'} ${s.path} [${s.open ?? 'no dialog'}]`;
    await page.goto(BASE + s.path);
    await page.waitForLoadState('networkidle');
    if (s.open) {
      if (s.open.startsWith('row:')) {
        await page.getByRole('button', { name: s.open.slice(4), exact: true }).first().click();
      } else {
        await page.getByRole('button', { name: s.open }).click();
      }
      await page.getByRole('dialog').waitFor();
    }
    await assertCounts(page, tag, s.fields, s.buttons ?? []);
    if (s.open) {
      await page.keyboard.press('Escape');
    }
  }
  if (mobile) {
    for (const path of ['/', '/transactions', '/categories', '/budgets']) {
      await page.goto(BASE + path);
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: 'Open menu' }).click();
      await assertCounts(page, `mobile ${path} [menu open]`, [], []);
    }
  }
  await ctx.close();
}
await browser.close();
console.log(failures === 0 ? `collisions: all ${checks} checks passed` : `collisions: ${failures} of ${checks} checks failed`);
process.exit(failures === 0 ? 0 : 1);
