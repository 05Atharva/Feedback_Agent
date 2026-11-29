import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db';
import type { Db } from '../src/db';

export interface TestCtx {
  app: Express;
  db: Db;
}

export function makeApp(clientDir = '/nonexistent-client-dir'): TestCtx {
  const db = openDatabase(':memory:');
  return { app: createApp(db, { clientDir, quiet: true }), db };
}

export async function mkCategory(
  app: Express,
  over: Partial<{ name: string; type: string; color: string }> = {},
) {
  const res = await request(app)
    .post('/api/categories')
    .send({ name: 'Groceries', type: 'expense', color: '#22C55E', ...over });
  if (res.status !== 201) throw new Error(`category create failed: ${JSON.stringify(res.body)}`);
  return res.body as { id: number; name: string; type: 'expense' | 'income'; color: string };
}

export async function mkTx(
  app: Express,
  categoryId: number,
  over: Record<string, unknown> = {},
) {
  const res = await request(app)
    .post('/api/transactions')
    .send({
      type: 'expense',
      amountCents: 1250,
      categoryId,
      date: '2026-03-15',
      description: 'Lunch',
      ...over,
    });
  if (res.status !== 201) throw new Error(`tx create failed: ${JSON.stringify(res.body)}`);
  return res.body as {
    id: number;
    amountCents: number;
    date: string;
    description: string;
    notes: string | null;
  };
}

export function expectValidation(body: { error: { code: string; details?: { field: string }[] } }, field?: string) {
  if (body.error.code !== 'VALIDATION_ERROR') throw new Error(`expected VALIDATION_ERROR got ${body.error.code}`);
  if (!body.error.details || body.error.details.length === 0) throw new Error('details empty');
  if (field && !body.error.details.some((d) => d.field === field)) {
    throw new Error(`no detail for field ${field}: ${JSON.stringify(body.error.details)}`);
  }
}
