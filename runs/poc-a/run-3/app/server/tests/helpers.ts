import request from 'supertest';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';

export interface TestContext {
  app: Express;
  db: DatabaseSync;
}

/** A fresh in-memory database and app; never touches server/data. */
export function makeContext(clientDist?: string): TestContext {
  const db = openDatabase(':memory:');
  const app = createApp(db, clientDist ? { clientDist } : {});
  return { app, db };
}

export async function addCategory(
  app: Express,
  overrides: Partial<{ name: string; type: string; color: string }> = {},
): Promise<{ id: number; name: string; type: string; color: string }> {
  const res = await request(app)
    .post('/api/categories')
    .send({ name: 'Groceries', type: 'expense', color: '#22c55e', ...overrides });
  if (res.status !== 201) throw new Error(`category create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function addTransaction(
  app: Express,
  categoryId: number,
  overrides: Record<string, unknown> = {},
): Promise<{ id: number; [key: string]: unknown }> {
  const res = await request(app)
    .post('/api/transactions')
    .send({
      type: 'expense',
      amountCents: 1250,
      categoryId,
      date: '2026-03-10',
      description: 'Lunch',
      ...overrides,
    });
  if (res.status !== 201) throw new Error(`transaction create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export function expectError(
  res: { status: number; body: { error?: { code: string; message: string; details?: { field: string }[] } } },
  status: number,
  code: string,
  field?: string,
): void {
  if (res.status !== status) throw new Error(`expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
  if (res.body.error?.code !== code) throw new Error(`expected code ${code}: ${JSON.stringify(res.body)}`);
  if (typeof res.body.error.message !== 'string' || res.body.error.message === '') {
    throw new Error('error.message must be a non-empty string');
  }
  if (status === 400) {
    const details = res.body.error.details;
    if (!Array.isArray(details) || details.length === 0) throw new Error('400 must carry non-empty details');
    if (field && !details.some((d) => d.field === field)) {
      throw new Error(`expected a detail for field ${field}: ${JSON.stringify(details)}`);
    }
  }
}
