import { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Db, openDatabase } from '../src/db.js';

export interface TestContext {
  app: Express;
  db: Db;
}

/** Fresh app backed by an isolated in-memory database. */
export function createTestContext(clientDist?: string): TestContext {
  const db = openDatabase(':memory:');
  const app = createApp({ db, quiet: true, clientDist });
  return { app, db };
}

export async function makeCategory(
  app: Express,
  overrides: Record<string, unknown> = {},
): Promise<{ id: number; name: string; type: 'expense' | 'income'; color: string }> {
  const res = await request(app)
    .post('/api/categories')
    .send({ name: 'Groceries', type: 'expense', color: '#22c55e', ...overrides });
  if (res.status !== 201) throw new Error(`makeCategory failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function makeTransaction(
  app: Express,
  categoryId: number,
  overrides: Record<string, unknown> = {},
): Promise<{ id: number } & Record<string, unknown>> {
  const res = await request(app)
    .post('/api/transactions')
    .send({
      type: 'expense',
      amountCents: 1250,
      categoryId,
      date: '2026-03-10',
      description: 'Test purchase',
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`makeTransaction failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

export function expectValidationField(body: unknown, field: string): void {
  const err = (body as { error: { code: string; details: { field: string }[] } }).error;
  if (err.code !== 'VALIDATION_ERROR') throw new Error(`expected VALIDATION_ERROR, got ${err.code}`);
  if (!err.details.some((d) => d.field === field)) {
    throw new Error(`expected detail for "${field}", got ${JSON.stringify(err.details)}`);
  }
}
