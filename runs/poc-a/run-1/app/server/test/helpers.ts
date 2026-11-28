import request from 'supertest';
import { createApp } from '../src/app.js';
import { type Db, openDatabase } from '../src/db.js';

export interface TestContext {
  db: Db;
  api: ReturnType<typeof request>;
}

export function setup(options?: Parameters<typeof createApp>[1]): TestContext {
  const db = openDatabase(':memory:');
  return { db, api: request(createApp(db, options)) };
}

export async function makeCategory(
  ctx: TestContext,
  name: string,
  type: 'expense' | 'income' = 'expense',
  color = '#22c55e',
): Promise<{ id: number; name: string; type: string; color: string }> {
  const res = await ctx.api.post('/api/categories').send({ name, type, color });
  if (res.status !== 201) throw new Error(`category create failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function makeTx(
  ctx: TestContext,
  categoryId: number,
  overrides: Record<string, unknown> = {},
): Promise<{ id: number; [k: string]: unknown }> {
  const res = await ctx.api.post('/api/transactions').send({
    type: 'expense',
    amountCents: 1000,
    categoryId,
    date: '2026-03-10',
    description: 'Test purchase',
    ...overrides,
  });
  if (res.status !== 201) throw new Error(`tx create failed: ${JSON.stringify(res.body)}`);
  return res.body;
}
