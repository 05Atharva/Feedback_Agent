#!/usr/bin/env node
// Generates .claude/agents/<name>.md from agents/<name>/{AGENT.md,SOUL.md} (+ shared builder rules).
// agents/ is the human-readable source of truth; .claude/agents/ is what Claude Code loads.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from './lib.mjs';

const BUILDERS = new Set(['backend-dev', 'frontend-dev', 'qa-engineer']);
const src = join(REPO, 'agents');
const dst = join(REPO, '.claude', 'agents');
mkdirSync(dst, { recursive: true });
const shared = readFileSync(join(src, '_shared', 'BUILDER_RULES.md'), 'utf8').trim();

for (const name of readdirSync(src)) {
  const agentFile = join(src, name, 'AGENT.md');
  if (!existsSync(agentFile)) continue; // orchestrator = main session, _shared = fragments
  const raw = readFileSync(agentFile, 'utf8').replace(/\r\n/g, '\n');
  const fm = raw.match(/^---\n[\s\S]*?\n---\n/);
  if (!fm) throw new Error(`${agentFile}: missing frontmatter`);
  const body = raw.slice(fm[0].length).trim();
  const soul = readFileSync(join(src, name, 'SOUL.md'), 'utf8').trim();
  const parts = [
    fm[0].trimEnd(),
    '',
    `<!-- GENERATED from agents/${name}/ by evaluation/scripts/build-agents.mjs. Edit the source, not this file. -->`,
    '',
    '# Soul',
    '',
    soul,
    '',
    '# Operating instructions',
    '',
    body,
  ];
  if (BUILDERS.has(name)) parts.push('', shared);
  writeFileSync(join(dst, `${name}.md`), parts.join('\n') + '\n');
  console.log(`built .claude/agents/${name}.md`);
}
