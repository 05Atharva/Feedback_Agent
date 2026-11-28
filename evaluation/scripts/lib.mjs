import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EVAL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = resolve(EVAL_DIR, '..');
export const SEALED = resolve(REPO, '..', 'Feedback_Agent_sealed');
export const isWin = process.platform === 'win32';

export const stripAnsi = (s) => String(s ?? '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');

/** Run a command synchronously; never throws. */
export function sh(cmd, { cwd, env, timeoutMs = 10 * 60_000 } = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, { cwd, env: { ...process.env, ...env }, shell: true, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  return {
    code: r.status ?? (r.error ? -1 : 0),
    out: stripAnsi(`${r.stdout ?? ''}\n${r.stderr ?? ''}`),
    ms: Date.now() - t0,
    timedOut: r.error?.code === 'ETIMEDOUT',
  };
}

export function freePort() {
  return new Promise((res, rej) => {
    const s = createServer();
    s.unref();
    s.on('error', rej);
    s.listen(0, () => { const { port } = s.address(); s.close(() => res(port)); });
  });
}

/** Start a long-running process; returns { proc, kill(), logs() }. */
export function startProc(cmd, { cwd, env } = {}) {
  const proc = spawn(cmd, { cwd, env: { ...process.env, ...env }, shell: true, detached: !isWin });
  let log = '';
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  return {
    proc,
    logs: () => stripAnsi(log),
    kill: () => {
      try {
        if (isWin) spawnSync(`taskkill /pid ${proc.pid} /T /F`, { shell: true });
        else process.kill(-proc.pid, 'SIGTERM');
      } catch { /* already gone */ }
    },
  };
}

export async function waitForHttp(url, timeoutMs = 60_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

export function readJson(p, fallback = null) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; }
}

/** Recursively list files under dir, skipping heavy/generated folders. */
export function walk(dir, skip = ['node_modules', '.git', 'dist', 'build', 'coverage', 'data', '.vite', 'test-results', 'playwright-report']) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (skip.includes(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, skip));
    else out.push(p);
  }
  return out;
}

export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const sd = (xs) => {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
};
