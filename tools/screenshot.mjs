#!/usr/bin/env node
// Usage: node tools/screenshot.mjs <url> <out.png> [--mobile] [--full]
// Captures a page with headless Chromium. Desktop = 1440x900, mobile = 375x812.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, 'package.json'));
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('playwright not installed: run `npm install --prefix tools` first');
  process.exit(2);
}

const [url, out, ...flags] = process.argv.slice(2);
if (!url || !out) {
  console.error('Usage: node tools/screenshot.mjs <url> <out.png> [--mobile] [--full]');
  process.exit(2);
}
const mobile = flags.includes('--mobile');
const full = flags.includes('--full') || true;

const browser = await chromium.launch();
try {
  const context = await browser.newContext(
    mobile
      ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 } },
  );
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(400);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  await page.screenshot({ path: out, fullPage: full });
  console.log(`saved ${out}${errors.length ? `\nconsole errors:\n- ${errors.join('\n- ')}` : ''}`);
} finally {
  await browser.close();
}
