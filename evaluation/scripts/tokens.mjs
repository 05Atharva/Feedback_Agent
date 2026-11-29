#!/usr/bin/env node
/**
 * Exact token & cost accounting for one run, from Claude Code's own transcripts.
 *
 *   node evaluation/scripts/tokens.mjs <RUN-ID> [--session <id>] [--out <file>]
 *
 * Finds the session whose first user message contains "RUN-ID: <RUN-ID>" in any
 * ~/.claude/projects/*Feedback-Agent* folder (worktree sessions get their own folder), then sums
 * usage from the main transcript and every subagent transcript (<session>/subagents/agent-*.jsonl,
 * typed via agent-*.meta.json). Assistant records are de-duplicated by message id (Claude Code
 * writes one record per content block with the same usage).
 *
 * Cut-off (--until-text <regex>, default /^\s*commit\b/i): the run ends at the first human
 * message (not a tool result or harness note) matching it, i.e. the operator's post-run
 * "commit everything" turn. Records at or after that moment are excluded from tokens, cost and
 * time, in the main transcript and in subagent transcripts alike.
 *
 * Time: wallClockMinutes = first to last record before the cut-off. activeMinutes = the same,
 * minus the time spent waiting on a human: for every human message after the kickoff (an
 * intervention), the gap between it and the record just before it.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { EVAL_DIR, readJson } from './lib.mjs';

const args = process.argv.slice(2);
const runId = args[0];
const opt = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
if (!runId) { console.error('usage: tokens.mjs <RUN-ID> [--session <id>] [--out <file>]'); process.exit(2); }
const pricing = readJson(join(EVAL_DIR, 'pricing.json'));
const projectsRoot = join(homedir(), '.claude', 'projects');
const untilRe = new RegExp(opt('--until-text') ?? String.raw`^\s*commit\b`, 'i');

function humanText(d) {
  if (d.type !== 'user' || d.isSidechain || d.isMeta) return '';
  const c = d.message?.content;
  const t = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join(' ') : '';
  return t.trim().startsWith('<') ? '' : t.trim();
}

function findCutoff(path) {
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.includes('"type":"user"')) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const t = humanText(d);
    if (t && untilRe.test(t)) return { at: d.timestamp, text: t.slice(0, 120) };
  }
  return null;
}

function findSession() {
  const wanted = opt('--session');
  const dirs = readdirSync(projectsRoot).filter((d) => /feedback.?agent/i.test(d)).map((d) => join(projectsRoot, d));
  const hits = [];
  for (const dir of dirs) for (const f of readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
    const id = basename(f, '.jsonl');
    if (wanted && id !== wanted) continue;
    const path = join(dir, f);
    if (wanted) return { id, dir, path };
    // first genuine user prompt
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      if (!line.includes('"type":"user"')) continue;
      let d; try { d = JSON.parse(line); } catch { continue; }
      if (d.type !== 'user' || d.isSidechain) continue;
      const c = d.message?.content;
      const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => b.text ?? '').join('\n') : '';
      if (!text.trim()) continue;
      if (new RegExp(`RUN-ID:\\s*${runId}\\b`).test(text)) hits.push({ id, dir, path });
      break;
    }
  }
  if (hits.length > 1) console.warn(`warning: ${hits.length} sessions match ${runId}; using the latest. Pass --session to choose.`);
  return hits.at(-1);
}

const work = []; // timestamps of agent activity (assistant turns and tool results), all transcripts
const empty = () => ({ requests: 0, input: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, thinking: 0, costUsd: 0 });
function add(acc, u, model) {
  const cw = u.cache_creation ?? {};
  const w1h = cw.ephemeral_1h_input_tokens ?? 0;
  const w5m = cw.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - w1h);
  const row = { input: u.input_tokens ?? 0, cacheWrite5m: w5m, cacheWrite1h: w1h, cacheRead: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0, thinking: u.output_tokens_details?.thinking_tokens ?? 0 };
  const p = pricing[model];
  const cost = p ? (row.input * p.input + row.cacheWrite5m * p.cache_write_5m + row.cacheWrite1h * p.cache_write_1h + row.cacheRead * p.cache_read + row.output * p.output) / 1e6 : 0;
  acc.requests++;
  for (const k of Object.keys(row)) acc[k] += row[k];
  acc.costUsd += cost;
}

function parseTranscript(path, cutoffAt) {
  const seen = new Set();
  const byModel = {};
  const stamps = [];
  const humanAt = [];
  let first = null, last = null, toolUses = 0;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    if (cutoffAt && d.timestamp && Date.parse(d.timestamp) >= Date.parse(cutoffAt)) continue;
    if (d.timestamp) { first ??= d.timestamp; last = d.timestamp; stamps.push(d.timestamp); }
    const ht = d.timestamp ? humanText(d) : '';
    if (ht && !/RUN-ID:/.test(ht)) humanAt.push({ at: d.timestamp, text: ht.slice(0, 80) });
    else if (d.timestamp && (d.type === 'assistant' || d.type === 'user')) work.push(Date.parse(d.timestamp));
    if (d.type !== 'assistant' || !d.message?.usage) continue;
    if (Array.isArray(d.message.content)) toolUses += d.message.content.filter((b) => b.type === 'tool_use').length;
    const key = d.message.id ?? d.requestId ?? d.uuid;
    if (seen.has(key)) continue;
    seen.add(key);
    const model = d.message.model ?? 'unknown';
    add((byModel[model] ??= empty()), d.message.usage, model);
  }
  return { byModel, first, last, toolUses, stamps, humanAt };
}

const total = (byModel) => Object.values(byModel).reduce((a, r) => { for (const k of Object.keys(a)) a[k] += r[k]; return a; }, empty());

const s = findSession();
if (!s) { console.error(`no session found containing "RUN-ID: ${runId}"`); process.exit(1); }
const cutoff = findCutoff(s.path);
const main = parseTranscript(s.path, cutoff?.at);
const stamps = [...main.stamps];
const subDir = join(s.dir, s.id, 'subagents');
const agents = [];
if (existsSync(subDir)) for (const f of readdirSync(subDir).filter((x) => x.endsWith('.jsonl'))) {
  const meta = readJson(join(subDir, f.replace(/\.jsonl$/, '.meta.json')), {});
  const t = parseTranscript(join(subDir, f), cutoff?.at);
  stamps.push(...t.stamps);
  if (!t.first) continue; // spawned entirely after the cut-off
  agents.push({ agentId: f.replace(/^agent-|\.jsonl$/g, ''), agentType: meta.agentType ?? 'unknown', description: meta.description, models: Object.keys(t.byModel), ...total(t.byModel), toolUses: t.toolUses, started: t.first, ended: t.last });
}
agents.sort((a, b) => String(a.started).localeCompare(String(b.started)));

const byAgentType = {};
for (const a of agents) {
  const r = (byAgentType[a.agentType] ??= { spawns: 0, ...empty(), toolUses: 0 });
  r.spawns++;
  for (const k of Object.keys(empty())) r[k] += a[k];
  r.toolUses += a.toolUses;
}
const orchestrator = { ...total(main.byModel), models: Object.keys(main.byModel), toolUses: main.toolUses };
const all = [orchestrator, ...agents];
const grand = all.reduce((acc, r) => { for (const k of Object.keys(empty())) acc[k] += r[k]; return acc; }, empty());
const allTimes = stamps.map((t) => Date.parse(t)).filter(Number.isFinite).sort((a, b) => a - b);
// human messages after the kickoff = interventions; the gap before each is time spent waiting on a person
const interventions = main.humanAt.map((h) => {
  const t = Date.parse(h.at);
  const prev = work.filter((x) => x < t).sort((a, b) => a - b).at(-1) ?? t;
  return { ...h, waitMinutes: +((t - prev) / 60000).toFixed(1) };
});
const waitMs = interventions.reduce((a, h) => a + h.waitMinutes * 60000, 0);
const activeMs = allTimes.length ? allTimes.at(-1) - allTimes[0] - waitMs : 0;
const result = {
  runId, sessionId: s.id, transcript: s.path,
  cutoff,
  wallClockMinutes: allTimes.length ? +((allTimes.at(-1) - allTimes[0]) / 60000).toFixed(1) : null,
  activeMinutes: +(activeMs / 60000).toFixed(1),
  interventions,
  totals: { ...grand, totalTokens: grand.input + grand.cacheWrite5m + grand.cacheWrite1h + grand.cacheRead + grand.output, costUsd: +grand.costUsd.toFixed(4) },
  orchestrator: { ...orchestrator, costUsd: +orchestrator.costUsd.toFixed(4) },
  subagentSpawns: agents.length,
  byAgentType,
  agents,
};
const out = opt('--out');
if (out) writeFileSync(out, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ runId, sessionId: s.id, cutoff, wallClockMinutes: result.wallClockMinutes, activeMinutes: result.activeMinutes, totals: result.totals, subagentSpawns: agents.length, byAgentType: Object.fromEntries(Object.entries(byAgentType).map(([k, v]) => [k, { spawns: v.spawns, output: v.output, costUsd: +v.costUsd.toFixed(3) }])) }, null, 2));
