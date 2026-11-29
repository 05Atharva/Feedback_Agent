import request from 'supertest';
import type { DatabaseSync } from 'node:sqlite';
import { createApp, type AppOptions } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';

export interface TestContext {
  db: DatabaseSync;
  api: ReturnType<typeof request>;
}

export function makeContext(options: AppOptions = {}): TestContext {
  const db = openDatabase(':memory:');
  const app = createApp(db, { staticDir: '/nonexistent-static-dir', logError: () => {}, ...options });
  return { db, api: request(app) };
}

export async function createCategory(
  ctx: TestContext,
  name: string,
  type: 'expense' | 'income' = 'expense',
  color = '#22c55e',
) {
  const res = await ctx.api.post('/api/categories').send({ name, type, color });
  if (res.status !== 201) throw new Error(`category create failed: ${res.status} ${res.text}`);
  return res.body as { id: number; name: string; type: string; color: string };
}

export async function createTransaction(
  ctx: TestContext,
  categoryId: number,
  overrides: Record<string, unknown> = {},
) {
  const res = await ctx.api.post('/api/transactions').send({
    type: 'expense',
    amountCents: 1000,
    categoryId,
    date: '2026-03-15',
    description: 'Test purchase',
    ...overrides,
  });
  if (res.status !== 201) throw new Error(`transaction create failed: ${res.status} ${res.text}`);
  return res.body as {
    id: number;
    amountCents: number;
    date: string;
    description: string;
    notes: string | null;
  };
}

export function expectError(
  res: { status: number; body: { error?: { code: string; message: string; details?: unknown[] } } },
  status: number,
  code: string,
) {
  if (res.status !== status || res.body.error?.code !== code) {
    throw new Error(`expected ${status} ${code}, got ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.error;
}
