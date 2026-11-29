#!/usr/bin/env node
/**
 * Builds anonymised copies of every run for the blind judge.
 *   node evaluation/scripts/blind.mjs
 * For each runs/poc-*\/run-*: copies app/ source (no node_modules/dist/coverage/data), screens/,
 * and a filtered metrics.json into blind/app-<code>/. The key (code -> run) is written to
 * ../Feedback_Agent_sealed/blind-key.json, outside the judge's reach, and only revealed by compare.mjs.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename, join, relative } from 'node:path';
import { REPO, SEALED, readJson, walk } from './lib.mjs';

const runsRoot = join(REPO, 'runs');
const blindRoot = join(REPO, 'blind');
rmSync(blindRoot, { recursive: true, force: true });
mkdirSync(join(blindRoot, 'scores'), { recursive: true });

const runs = [];
for (const poc of readdirSync(runsRoot).filter((d) => d.startsWith('poc-'))) {
  for (const run of readdirSync(join(runsRoot, poc)).filter((d) => d.startsWith('run-'))) {
    if (existsSync(join(runsRoot, poc, run, 'app'))) runs.push(`${poc}/${run}`);
  }
}
// random order + random codes so position carries no information
runs.sort(() => Math.random() - 0.5);
const key = {};
const leaks = [];
const SKIP = ['node_modules', '.git', 'dist', 'build', 'coverage', 'data', '.vite', 'test-results'];
for (const run of runs) {
  const code = `app-${randomBytes(2).toString('hex').toUpperCase()}`;
  key[code] = run;
  const src = join(runsRoot, run);
  const dst = join(blindRoot, code);
  cpSync(join(src, 'app'), join(dst, 'app'), { recursive: true, filter: (p) => !SKIP.some((s) => p.split(/[\\/]/).includes(s)) && !p.endsWith('.db') });
  // only the evaluator's 8 standard screenshots, never a run's own (which could differ between arms)
  const EVAL_SHOT = /^(dashboard|transactions|categories|budgets)-(desktop|mobile)\.png$/;
  if (existsSync(join(src, 'screens'))) cpSync(join(src, 'screens'), join(dst, 'screens'), { recursive: true, filter: (p) => p === join(src, 'screens') || EVAL_SHOT.test(basename(p)) });
  const met = readJson(join(src, 'metrics.json'), {});
  const s = met.steps ?? {};
  writeFileSync(join(dst, 'metrics.json'), JSON.stringify({
    build: s.build?.exitCode, typecheckErrors: s.typecheck?.errors, sharedLint: s.sharedLint && { errors: s.sharedLint.errors, warnings: s.sharedLint.warnings },
    loc: s.loc, duplication: s.duplication, ownTests: s.ownTests && { passed: s.ownTests.passed, failed: s.ownTests.failed, coverage: s.ownTests.coverage },
    hiddenPassRate: s.hiddenTests?.passRate, lighthouseAvg: s.seededUi?.lighthouseAvg,
  }, null, 2));
  // flag process words that could unblind the judge (reported, not removed)
  for (const f of walk(join(dst, 'app'))) {
    if (!/\.(ts|tsx|md|json|js)$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    const hit = text.match(/\b(feedback[- ]?(agent|reviewer|round)|poc[- ]?[ab]\b|orchestrator|sub-?agent|round \d+ review)/i);
    if (hit) leaks.push(`${code}: ${relative(blindRoot, f)} -> "${hit[0]}"`);
  }
}
mkdirSync(SEALED, { recursive: true });
writeFileSync(join(SEALED, 'blind-key.json'), JSON.stringify(key, null, 2));
writeFileSync(join(blindRoot, 'APPS.txt'), Object.keys(key).join('\n') + '\n');
console.log(`blinded ${runs.length} runs -> blind/ (key stored in ${SEALED})`);
if (leaks.length) console.log(`possible unblinding text (review before judging):\n- ${leaks.join('\n- ')}`);
