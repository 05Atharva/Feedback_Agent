import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';
import { seedDatabase } from '../src/seed.js';

const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

describe.each([
  ['mid month', new Date(2026, 5, 17)],
  ['first day of month', new Date(2026, 0, 1)],
  ['end of month', new Date(2026, 6, 31)],
])('seedDatabase (%s)', (_label, today) => {
  it('inserts the required demo data', async () => {
    const db = openDatabase(':memory:');
    const result = seedDatabase(db, today);
    expect(result.categories).toBeGreaterThanOrEqual(8);
    expect(result.transactions).toBeGreaterThanOrEqual(60);
    const app = createApp(db);
    const categories = (await request(app).get('/api/categories')).body;
    expect(new Set(categories.map((c: { type: string }) => c.type))).toEqual(new Set(['expense', 'income']));
    const all = (await request(app).get('/api/transactions?pageSize=100&sort=date')).body;
    expect(all.total).toBe(result.transactions);
    const todayStr = `${monthOf(today)}-${String(today.getDate()).padStart(2, '0')}`;
    expect(all.data.every((t: { date: string }) => t.date <= todayStr)).toBe(true);
    const budgets = (await request(app).get(`/api/budgets?month=${monthOf(today)}`)).body;
    expect(budgets.length).toBeGreaterThanOrEqual(3);
    expect(budgets.some((b: { remainingCents: number }) => b.remainingCents < 0)).toBe(true);
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    expect((await request(app).get(`/api/budgets?month=${monthOf(prev)}`)).body.length).toBeGreaterThanOrEqual(1);
    const trend = (await request(app).get(`/api/summary/trend?end=${monthOf(today)}`)).body;
    expect(trend.filter((p: { expenseCents: number }) => p.expenseCents > 0).length).toBe(6);
    db.close();
  });
});

describe('seedDatabase idempotence', () => {
  it('replaces existing data instead of duplicating it', () => {
    const db = openDatabase(':memory:');
    const today = new Date(2026, 5, 17);
    const first = seedDatabase(db, today);
    const second = seedDatabase(db, today);
    expect(second).toEqual(first);
    const count = (db.prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number }).n;
    expect(count).toBe(first.transactions);
    db.close();
  });
});
