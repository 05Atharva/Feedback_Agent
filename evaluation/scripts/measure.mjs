#!/usr/bin/env node
/**
 * Automated, identical measurement of one app.
 *
 *   node evaluation/scripts/measure.mjs <runDir> [--hidden <hiddenTestsDir>] [--skip-install] [--skip-lighthouse]
 *
 * <runDir> contains app/. Writes <runDir>/metrics.json and <runDir>/screens/*.png.
 * The hidden tests dir defaults to evaluation/hidden-tests (present only after unsealing).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { EVAL_DIR, freePort, readJson, sh, startProc, waitForHttp, walk } from './lib.mjs';

const args = process.argv.slice(2);
const runDir = resolve(args[0] ?? '');
const flag = (f) => args.includes(f);
const opt = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const appDir = join(runDir, 'app');
const hiddenDir = resolve(opt('--hidden', join(EVAL_DIR, 'hidden-tests')));
if (!existsSync(appDir)) { console.error(`no app/ in ${runDir}`); process.exit(2); }

const require = createRequire(join(EVAL_DIR, 'package.json'));
const m = { runDir: relative(resolve(EVAL_DIR, '..'), runDir).replaceAll('\\', '/'), measuredAt: new Date().toISOString(), steps: {} };
const log = (...a) => console.log('[measure]', ...a);
const tmp = mkdtempSync(join(tmpdir(), 'ledgerly-measure-'));

function step(name, fn) {
  log(name);
  const t0 = Date.now();
  try { m.steps[name] = { ok: true, ...fn() }; } catch (e) { m.steps[name] = { ok: false, error: String(e?.stack ?? e) }; }
  m.steps[name].ms = Date.now() - t0;
}
async function astep(name, fn) {
  log(name);
  const t0 = Date.now();
  try { m.steps[name] = { ok: true, ...(await fn()) }; } catch (e) { m.steps[name] = { ok: false, error: String(e?.stack ?? e) }; }
  m.steps[name].ms = Date.now() - t0;
}

/* 1. install / build / typecheck / own lint */
if (!flag('--skip-install')) step('install', () => { const r = sh('npm install --no-audit --no-fund', { cwd: appDir }); return { exitCode: r.code, tail: r.out.slice(-1500) }; });
step('build', () => { const r = sh('npm run build', { cwd: appDir }); return { exitCode: r.code, tail: r.out.slice(-2000) }; });
step('typecheck', () => {
  const r = sh('npm run typecheck', { cwd: appDir });
  return { exitCode: r.code, errors: (r.out.match(/error TS\d+/g) ?? []).length, tail: r.out.slice(-2000) };
});
step('ownLint', () => { const r = sh('npm run lint', { cwd: appDir }); return { exitCode: r.code, tail: r.out.slice(-1500) }; });

/* 2. shared static analysis */
step('sharedLint', () => {
  const eslintBin = join(EVAL_DIR, 'node_modules', 'eslint', 'bin', 'eslint.js');
  const cfg = join(EVAL_DIR, 'eslint.config.mjs');
  const out = join(tmp, 'eslint.json');
  sh(`node "${eslintBin}" -c "${cfg}" --no-warn-ignored --format json -o "${out}" server client`, { cwd: appDir });
  const res = readJson(out, []);
  const byRule = {};
  let errors = 0, warnings = 0;
  for (const f of res) for (const msg of f.messages) {
    if (msg.severity === 2) errors++; else warnings++;
    const k = msg.ruleId ?? 'parse';
    byRule[k] = (byRule[k] ?? 0) + 1;
  }
  return { files: res.length, errors, warnings, complexityViolations: byRule.complexity ?? 0, longFunctions: byRule['max-lines-per-function'] ?? 0, explicitAny: byRule['@typescript-eslint/no-explicit-any'] ?? 0, byRule };
});

const isTest = (p) => /\.(test|spec)\.[tj]sx?$/.test(p) || /[\\/](__tests__|tests?)[\\/]/.test(p);
const srcFiles = walk(appDir).filter((p) => /\.(ts|tsx)$/.test(p) && !p.endsWith('.d.ts'));
step('loc', () => {
  const count = (p) => readFileSync(p, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;
  const sum = (fs) => fs.reduce((a, p) => a + count(p), 0);
  const prod = srcFiles.filter((p) => !isTest(p));
  const tests = srcFiles.filter(isTest);
  const area = (fs, a) => fs.filter((p) => relative(appDir, p).startsWith(a));
  return {
    prodFiles: prod.length, testFiles: tests.length,
    prodLoc: sum(prod), testLoc: sum(tests),
    serverProdLoc: sum(area(prod, 'server')), clientProdLoc: sum(area(prod, 'client')),
    testToProdRatio: +(sum(tests) / Math.max(1, sum(prod))).toFixed(3),
    docs: { readme: existsSync(join(appDir, 'README.md')), decisions: existsSync(join(appDir, 'DECISIONS.md')) },
  };
});

step('duplication', () => {
  const bin = join(EVAL_DIR, 'node_modules', 'jscpd', 'bin', 'jscpd');
  const out = join(tmp, 'jscpd');
  sh(`node "${bin}" --silent --min-tokens 50 --format "typescript,tsx" --ignore "**/node_modules/**,**/dist/**,**/coverage/**,**/*.test.*,**/*.spec.*,**/__tests__/**" --reporters json --output "${out}" server client`, { cwd: appDir });
  const r = readJson(join(out, 'jscpd-report.json'), null);
  const t = r?.statistics?.total ?? {};
  return { duplicatedLinesPct: t.percentage ?? null, clones: t.clones ?? null, duplicatedLines: t.duplicatedLines ?? null };
});

/* 3. builder-written tests + coverage */
step('ownTests', () => {
  const r = sh('npm run test:coverage', { cwd: appDir, timeoutMs: 15 * 60_000 });
  const counts = { passed: 0, failed: 0, skipped: 0, todo: 0 };
  for (const line of r.out.split('\n')) {
    const mm = line.match(/^\s*Tests\s+(.+)$/);
    if (!mm) continue;
    for (const k of Object.keys(counts)) {
      const n = mm[1].match(new RegExp(`(\\d+)\\s+${k}`));
      if (n) counts[k] += +n[1];
    }
  }
  const cov = { lines: [0, 0], statements: [0, 0], branches: [0, 0], functions: [0, 0] };
  const perArea = {};
  for (const area of ['server', 'client']) {
    const s = readJson(join(appDir, area, 'coverage', 'coverage-summary.json'), null);
    perArea[area] = s?.total ? { lines: s.total.lines.pct, branches: s.total.branches.pct } : null;
    if (s?.total) for (const k of Object.keys(cov)) { cov[k][0] += s.total[k].covered; cov[k][1] += s.total[k].total; }
  }
  const pct = Object.fromEntries(Object.entries(cov).map(([k, [c, t]]) => [k, t ? +((100 * c) / t).toFixed(1) : null]));
  return { exitCode: r.code, ...counts, total: counts.passed + counts.failed + counts.skipped + counts.todo, coverage: pct, coverageByArea: perArea, tail: r.out.slice(-2500) };
});

/* 4. hidden acceptance tests against the production build */
async function withServer(dbName, fn) {
  const port = await freePort();
  const db = join(tmp, dbName);
  const srv = startProc('npm start', { cwd: appDir, env: { PORT: String(port), DB_PATH: db, NODE_ENV: 'production' } });
  try {
    const up = await waitForHttp(`http://localhost:${port}/api/health`, 90_000);
    if (!up) throw new Error(`server did not become healthy on :${port}\n${srv.logs().slice(-2000)}`);
    return await fn(`http://localhost:${port}`, db);
  } finally { srv.kill(); }
}

await astep('hiddenTests', async () => {
  if (!existsSync(join(hiddenDir, 'playwright.config.ts'))) return { skipped: true, reason: `no hidden tests at ${hiddenDir} (still sealed?)` };
  return withServer('hidden.db', async (url) => {
    const resultsFile = join(runDir, 'hidden-results.json');
    sh('npx playwright test', { cwd: hiddenDir, env: { APP_URL: url, RESULTS_FILE: resultsFile }, timeoutMs: 30 * 60_000 });
    const res = readJson(resultsFile, null);
    if (!res) throw new Error('no playwright results');
    const byProject = {};
    const failures = [];
    const axe = [];
    const visit = (suite, file) => {
      for (const spec of suite.specs ?? []) for (const t of spec.tests ?? []) {
        const p = (byProject[t.projectName] ??= { passed: 0, failed: 0, skipped: 0, total: 0 });
        const status = t.status === 'expected' ? 'passed' : t.status === 'skipped' ? 'skipped' : 'failed';
        p[status]++; p.total++;
        if (status === 'failed') {
          const err = t.results?.[0]?.error?.message ?? '';
          failures.push({ project: t.projectName, file: file ?? suite.file, title: spec.title, error: err.slice(0, 400) });
        }
        for (const a of t.annotations ?? []) if (a.type === 'axe') axe.push(JSON.parse(a.description));
      }
      for (const s of suite.suites ?? []) visit(s, file ?? suite.file);
    };
    for (const s of res.suites ?? []) visit(s, s.file);
    const all = Object.values(byProject).reduce((a, p) => ({ passed: a.passed + p.passed, total: a.total + p.total }), { passed: 0, total: 0 });
    const axeTotals = axe.reduce((a, x) => { for (const k of Object.keys(x.counts)) a[k] = (a[k] ?? 0) + x.counts[k]; return a; }, {});
    return { byProject, passed: all.passed, total: all.total, passRate: +(all.passed / Math.max(1, all.total)).toFixed(4), failures, axeByRoute: axe, axeTotals };
  });
});

/* 5. Lighthouse + screenshots on seeded data */
await astep('seededUi', async () => withServer('seeded.db', async (url, db) => {
  const seed = sh('npm run seed', { cwd: appDir, env: { DB_PATH: db } });
  const out = { seedExitCode: seed.code };
  const { chromium } = require('playwright');
  const routes = { dashboard: '/', transactions: '/transactions', categories: '/categories', budgets: '/budgets' };

  // screenshots for the blind judge
  // Only our own <route>-<viewport>.png files are replaced: a run may keep its own screenshots here.
  const screens = join(runDir, 'screens');
  mkdirSync(screens, { recursive: true });
  for (const name of Object.keys(routes)) for (const vp of ['desktop', 'mobile']) rmSync(join(screens, `${name}-${vp}.png`), { force: true });
  const browser = await chromium.launch();
  try {
  const consoleErrors = {};
  for (const [vp, opts] of Object.entries({ desktop: { viewport: { width: 1440, height: 900 } }, mobile: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } })) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    for (const [name, path] of Object.entries(routes)) {
      const errs = [];
      page.removeAllListeners('console');
      page.on('console', (msg) => msg.type() === 'error' && errs.push(msg.text()));
      await page.goto(url + path, { waitUntil: 'networkidle' }).catch(() => {});
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(screens, `${name}-${vp}.png`), fullPage: true });
      if (errs.length) consoleErrors[`${name}-${vp}`] = errs.slice(0, 5);
    }
    await ctx.close();
  }
  out.consoleErrors = consoleErrors;
  out.consoleErrorCount = Object.values(consoleErrors).reduce((a, e) => a + e.length, 0);

  // lighthouse (desktop preset), using the same Chromium build
  if (!flag('--skip-lighthouse')) {
    const imp = (spec) => import(pathToFileURL(require.resolve(spec)).href);
    const lighthouse = (await imp('lighthouse')).default;
    const chromeLauncher = await imp('chrome-launcher');
    const lhRoot = join(EVAL_DIR, 'node_modules', 'lighthouse');
    const desktopConfig = (await import(pathToFileURL(join(lhRoot, 'core', 'config', 'desktop-config.js')).href)).default;
    const chrome = await chromeLauncher.launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
    out.lighthouse = {};
    try {
      for (const [name, path] of Object.entries(routes)) {
        const r = await lighthouse(url + path, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices'] }, desktopConfig);
        const c = r.lhr.categories;
        out.lighthouse[name] = { performance: Math.round(c.performance.score * 100), accessibility: Math.round(c.accessibility.score * 100), bestPractices: Math.round(c['best-practices'].score * 100) };
      }
    } finally { await chrome.kill(); }
    const vals = Object.values(out.lighthouse);
    const avg = (k) => Math.round(vals.reduce((a, v) => a + v[k], 0) / vals.length);
    out.lighthouseAvg = { performance: avg('performance'), accessibility: avg('accessibility'), bestPractices: avg('bestPractices') };
  }
  } finally { await browser.close().catch(() => {}); }
  return out;
}));

writeFileSync(join(runDir, 'metrics.json'), JSON.stringify(m, null, 2));
rmSync(tmp, { recursive: true, force: true });
log(`wrote ${join(runDir, 'metrics.json')}`);
process.exit(0); // don't let a stray child handle keep the evaluator alive
