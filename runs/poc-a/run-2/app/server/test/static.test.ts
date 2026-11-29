import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';

// The dist directory sits below a dot-directory, like a repository under ".claude/worktrees".
const base = mkdtempSync(path.join(tmpdir(), 'ledgerly-static-'));
const dist = path.join(base, '.hidden', 'dist');
mkdirSync(path.join(dist, 'assets'), { recursive: true });
writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>Ledgerly SPA</title>');
writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
writeFileSync(path.join(dist, '.secret'), 'hidden');
afterAll(() => rmSync(base, { recursive: true, force: true }));

const api = request(createApp(openDatabase(':memory:'), { staticDir: dist, logError: () => {} }));

describe('static serving below a dot-directory', () => {
  it('serves / and deep links with index.html', async () => {
    for (const p of ['/', '/budgets', '/transactions/deep/link']) {
      const res = await api.get(p);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.text).toContain('Ledgerly SPA');
    }
  });

  it('serves existing assets with the right content type', async () => {
    const res = await api.get('/assets/app.js');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  it('returns a clean 404 (no stack trace) for missing assets and dotfiles', async () => {
    for (const p of ['/assets/nope.js', '/favicon.ico', '/.secret', '/assets/.secret']) {
      const res = await api.get(p);
      expect(res.status).toBe(404);
      expect(res.text).toBe('Not found');
      expect(res.text).not.toMatch(/<html|NotFoundError|\bat \w+/);
    }
  });

  it('never returns an HTML stack trace for malformed URLs', async () => {
    const res = await api.get('/%E0%A4%A');
    expect([200, 400, 404]).toContain(res.status);
    expect(res.text).not.toMatch(/<pre>|Error:|\bat \w+/);
  });

  it('keeps JSON 404 for unknown /api routes', async () => {
    const res = await api.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
