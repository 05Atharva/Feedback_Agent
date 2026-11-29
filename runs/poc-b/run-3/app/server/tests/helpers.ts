import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';

export function makeApp(): Express {
  return createApp(openDatabase(':memory:'), { clientDist: '/nonexistent-client-dist' });
}

export type Api = ReturnType<typeof request>;

export interface Fixture {
  app: Express;
  expenseCat: number;
  incomeCat: number;
}

export async function createCategory(
  app: Express,
  name: string,
  type: 'expense' | 'income',
  color = '#22c55e',
): Promise<number> {
  const res = await request(app).post('/api/categories').send({ name, type, color });
  if (res.status !== 201) throw new Error(`createCategory failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.id as number;
}

export async function createTransaction(
  app: Express,
  body: Record<string, unknown>,
): Promise<{ id: number; createdAt: string; updatedAt: string }> {
  const res = await request(app).post('/api/transactions').send(body);
  if (res.status !== 201) throw new Error(`createTransaction failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function makeFixture(): Promise<Fixture> {
  const app = makeApp();
  const expenseCat = await createCategory(app, 'Groceries', 'expense', '#22c55e');
  const incomeCat = await createCategory(app, 'Salary', 'income', '#16a34a');
  return { app, expenseCat, incomeCat };
}

export function expectValidation(body: { error: { code: string; details?: Array<{ field: string }> } }, field?: string): void {
  if (body.error.code !== 'VALIDATION_ERROR') throw new Error(`expected VALIDATION_ERROR, got ${body.error.code}`);
  if (!body.error.details || body.error.details.length === 0) throw new Error('details must be non-empty');
  if (field && !body.error.details.some((d) => d.field === field)) {
    throw new Error(`expected detail for field ${field}, got ${JSON.stringify(body.error.details)}`);
  }
}
