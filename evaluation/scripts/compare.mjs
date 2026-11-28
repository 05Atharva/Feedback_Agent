#!/usr/bin/env node
/**
 * Aggregates every run into report/results.json and report/RESULTS.md.
 *   node evaluation/scripts/compare.mjs
 * Inputs per run (runs/poc-x/run-n/): run.json, metrics.json, tokens.json; judge scores from
 * blind/scores/*.json mapped back through ../Feedback_Agent_sealed/blind-key.json.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO, SEALED, mean, readJson, sd } from './lib.mjs';

const runsRoot = join(REPO, 'runs');
const key = readJson(join(SEALED, 'blind-key.json'), {});
const codeFor = Object.fromEntries(Object.entries(key).map(([code, run]) => [run, code]));

const pct = (p) => (p == null ? null : +(p * 100).toFixed(1));
const projRate = (h, p) => (h?.byProject?.[p] ? pct(h.byProject[p].passed / h.byProject[p].total) : null);

const runs = [];
for (const poc of readdirSync(runsRoot).filter((d) => d.startsWith('poc-')).sort()) {
  for (const run of readdirSync(join(runsRoot, poc)).filter((d) => d.startsWith('run-')).sort()) {
    const dir = join(runsRoot, poc, run);
    const id = `${poc}/${run}`;
    const met = readJson(join(dir, 'metrics.json'), { steps: {} });
    const tok = readJson(join(dir, 'tokens.json'), null);
    const rj = readJson(join(dir, 'run.json'), {});
    const judge = codeFor[id] ? readJson(join(REPO, 'blind', 'scores', `${codeFor[id]}.json`), null) : null;
    const s = met.steps ?? {};
    const h = s.hiddenTests ?? {};
    const judgeScores = judge ? Object.fromEntries(Object.entries(judge.scores).map(([k, v]) => [k, v.score])) : {};
    const row = {
      id, arm: poc === 'poc-a' ? 'A' : 'B', blindCode: codeFor[id] ?? null,
      // correctness
      hiddenPassRate: pct(h.passRate), hiddenApi: projRate(h, 'api'), hiddenContract: projRate(h, 'contract'), hiddenE2e: projRate(h, 'e2e'),
      hiddenPassed: h.passed ?? null, hiddenTotal: h.total ?? null,
      // static quality
      buildOk: s.build ? s.build.exitCode === 0 : null, typecheckErrors: s.typecheck?.errors ?? null,
      lintErrors: s.sharedLint?.errors ?? null, lintWarnings: s.sharedLint?.warnings ?? null,
      complexityViolations: s.sharedLint?.complexityViolations ?? null, duplicationPct: s.duplication?.duplicatedLinesPct ?? null,
      prodLoc: s.loc?.prodLoc ?? null, testLoc: s.loc?.testLoc ?? null, testToProd: s.loc?.testToProdRatio ?? null,
      // builder tests
      ownTestsTotal: s.ownTests?.total ?? null, ownTestsFailed: s.ownTests?.failed ?? null,
      coverageLines: s.ownTests?.coverage?.lines ?? null, coverageBranches: s.ownTests?.coverage?.branches ?? null,
      // UI
      lhPerformance: s.seededUi?.lighthouseAvg?.performance ?? null, lhAccessibility: s.seededUi?.lighthouseAvg?.accessibility ?? null,
      lhBestPractices: s.seededUi?.lighthouseAvg?.bestPractices ?? null,
      axeSeriousCritical: h.axeTotals ? (h.axeTotals.serious ?? 0) + (h.axeTotals.critical ?? 0) : null,
      consoleErrors: s.seededUi?.consoleErrorCount ?? null,
      judgeMean: Object.keys(judgeScores).length ? +mean(Object.values(judgeScores)).toFixed(2) : null,
      judgeScores,
      // cost & process
      totalTokens: tok?.totals?.totalTokens ?? null, outputTokens: tok?.totals?.output ?? null, costUsd: tok?.totals?.costUsd ?? null,
      orchestratorCostUsd: tok?.orchestrator?.costUsd ?? null,
      feedbackCostUsd: tok?.byAgentType?.['feedback-reviewer'] ? +tok.byAgentType['feedback-reviewer'].costUsd.toFixed(4) : 0,
      wallClockMin: tok?.wallClockMinutes ?? null, subagentSpawns: tok?.subagentSpawns ?? null,
      feedbackRounds: rj.feedbackRounds ?? null, feedbackHistory: rj.feedbackHistory ?? null,
    };
    row.costPerHiddenPass = row.costUsd != null && row.hiddenPassed ? +(row.costUsd / row.hiddenPassed).toFixed(4) : null;
    runs.push(row);
  }
}

// metric id, label, direction (+1 higher is better, -1 lower is better, 0 neutral)
const METRICS = [
  ['hiddenPassRate', 'Hidden acceptance tests passed (%)', 1],
  ['hiddenApi', '  API contract tests (%)', 1],
  ['hiddenContract', '  UI testability contract (%)', 1],
  ['hiddenE2e', '  E2E flows + responsive + a11y (%)', 1],
  ['judgeMean', 'Blind judge mean score (1-5)', 1],
  ['typecheckErrors', 'TypeScript errors', -1],
  ['lintErrors', 'Shared-lint errors', -1],
  ['lintWarnings', 'Shared-lint warnings', -1],
  ['complexityViolations', 'Functions with complexity > 10', -1],
  ['duplicationPct', 'Duplicated lines (%)', -1],
  ['ownTestsTotal', 'Builder-written tests (count)', 1],
  ['ownTestsFailed', 'Builder-written tests failing', -1],
  ['coverageLines', 'Line coverage (%)', 1],
  ['coverageBranches', 'Branch coverage (%)', 1],
  ['lhPerformance', 'Lighthouse performance', 1],
  ['lhAccessibility', 'Lighthouse accessibility', 1],
  ['lhBestPractices', 'Lighthouse best practices', 1],
  ['axeSeriousCritical', 'axe serious+critical violations', -1],
  ['consoleErrors', 'Browser console errors', -1],
  ['prodLoc', 'Production LOC', 0],
  ['testToProd', 'Test LOC / prod LOC', 1],
  ['totalTokens', 'Total tokens (incl. cache reads)', -1],
  ['outputTokens', 'Output tokens', -1],
  ['costUsd', 'API-equivalent cost (USD)', -1],
  ['feedbackCostUsd', '  of which feedback agent (USD)', 0],
  ['costPerHiddenPass', 'Cost per hidden test passed (USD)', -1],
  ['wallClockMin', 'Wall-clock time (min)', -1],
  ['subagentSpawns', 'Subagent spawns', 0],
  ['feedbackRounds', 'Feedback rounds', 0],
];

const arms = { A: runs.filter((r) => r.arm === 'A'), B: runs.filter((r) => r.arm === 'B') };
const summary = METRICS.map(([k, label, dir]) => {
  const vals = (arm) => arms[arm].map((r) => r[k]).filter((v) => typeof v === 'number');
  const a = vals('A'), b = vals('B');
  const ma = mean(a), mb = mean(b);
  const delta = ma != null && mb != null ? mb - ma : null;
  const better = delta == null || dir === 0 || delta === 0 ? '' : (delta * dir > 0 ? 'B' : 'A');
  return { metric: k, label, direction: dir, A: { n: a.length, mean: ma, sd: sd(a), min: a.length ? Math.min(...a) : null, max: a.length ? Math.max(...a) : null }, B: { n: b.length, mean: mb, sd: sd(b), min: b.length ? Math.min(...b) : null, max: b.length ? Math.max(...b) : null }, deltaBminusA: delta, relDeltaPct: ma ? +((100 * delta) / Math.abs(ma)).toFixed(1) : null, better,
    // "clear" = ranges don't overlap (with n=3 this is the honest bar; no p-values claimed)
    nonOverlapping: a.length && b.length ? (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) : false };
});

mkdirSync(join(REPO, 'report'), { recursive: true });
writeFileSync(join(REPO, 'report', 'results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), runs, summary }, null, 2));

const f = (v, d = 1) => (v == null ? '-' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(d)) : String(v));
const md = [];
md.push('# Results: POC A (no feedback) vs POC B (feedback agent)', '', `Generated ${new Date().toISOString()}. n = ${arms.A.length} (A) / ${arms.B.length} (B) runs.`, '');
md.push('With n=3 per arm these are descriptive statistics. "Clear" = the two arms\' ranges do not overlap.', '');
md.push('| Metric | A mean ± sd | B mean ± sd | Δ (B−A) | Δ % | Better | Clear |', '|---|---|---|---|---|---|---|');
for (const r of summary) md.push(`| ${r.label} | ${f(r.A.mean, 2)} ± ${f(r.A.sd, 2)} | ${f(r.B.mean, 2)} ± ${f(r.B.sd, 2)} | ${f(r.deltaBminusA, 2)} | ${f(r.relDeltaPct)} | ${r.better} | ${r.nonOverlapping ? 'yes' : ''} |`);
md.push('', '## Per run', '');
const cols = ['id', 'blindCode', 'hiddenPassRate', 'judgeMean', 'typecheckErrors', 'lintErrors', 'ownTestsTotal', 'coverageLines', 'lhAccessibility', 'costUsd', 'wallClockMin', 'feedbackRounds'];
md.push(`| ${cols.join(' | ')} |`, `|${cols.map(() => '---').join('|')}|`);
for (const r of runs) md.push(`| ${cols.map((c) => f(r[c], 2)).join(' | ')} |`);
const fb = runs.filter((r) => r.feedbackHistory?.length);
if (fb.length) {
  md.push('', '## Feedback loop convergence (POC B)', '', '| run | round | verdict | blocker | major | minor | nit | accepted | rejected |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of fb) for (const h of r.feedbackHistory) md.push(`| ${r.id} | ${h.round} | ${h.verdict} | ${h.blocker} | ${h.major} | ${h.minor} | ${h.nit} | ${h.accepted} | ${h.rejected} |`);
}
writeFileSync(join(REPO, 'report', 'RESULTS.md'), md.join('\n') + '\n');
console.log(`wrote report/results.json and report/RESULTS.md (${runs.length} runs)`);
if (!existsSync(join(SEALED, 'blind-key.json'))) console.log('note: no blind key yet, judge scores not mapped');
