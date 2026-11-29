import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';
import { seedDatabase } from '../src/seed.ts';

const pad = (n: number) => String(n).padStart(2, '0');

function seeded(today: Date) {
  const db = openDatabase(':memory:');
  const result = seedDatabase(db, today);
  return { db, result, app: createApp(db, { clientDist: '/nonexistent' }) };
}

describe('seed', () => {
  it.each([new Date(2026, 10, 29), new Date(2026, 2, 1), new Date(2026, 0, 31)])(
    'produces realistic data without future dates (%s)',
    async (today) => {
      const { result, app } = seeded(today);
      const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
      const month = todayStr.slice(0, 7);

      expect(result.categories).toBeGreaterThanOrEqual(8);
      expect(result.transactions).toBeGreaterThanOrEqual(60);
      expect(result.budgets).toBeGreaterThanOrEqual(3);

      const cats = (await request(app).get('/api/categories')).body as Array<{ type: string; color: string }>;
      expect(cats.length).toBeGreaterThanOrEqual(8);
      expect(new Set(cats.map((c) => c.type))).toEqual(new Set(['expense', 'income']));
      expect(new Set(cats.map((c) => c.color)).size).toBe(cats.length);

      const list = (await request(app).get('/api/transactions?pageSize=100&sort=-date')).body;
      expect(list.total).toBe(result.transactions);
      expect(list.data[0].date <= todayStr).toBe(true);
      const months = new Set((await request(app).get('/api/transactions/export.csv')).text.split('\n').slice(1).filter(Boolean).map((l) => l.split(',')[1]?.slice(0, 7)));
      expect(months.size).toBe(6);
      expect(months.has(month)).toBe(true);

      const budgets = (await request(app).get(`/api/budgets?month=${month}`)).body as Array<{ percentUsed: number }>;
      expect(budgets.length).toBeGreaterThanOrEqual(3);
    },
  );

  it('has a mix of under and over budget for a mid-month date', () => {
    const { app } = seeded(new Date(2026, 10, 29));
    return request(app)
      .get('/api/budgets?month=2026-11')
      .then((res) => {
        const used = (res.body as Array<{ percentUsed: number }>).map((b) => b.percentUsed);
        expect(used.some((p) => p > 100)).toBe(true);
        expect(used.some((p) => p < 100)).toBe(true);
      });
  });

  it('is re-runnable: it clears existing rows first', () => {
    const db = openDatabase(':memory:');
    const first = seedDatabase(db, new Date(2026, 10, 29));
    const second = seedDatabase(db, new Date(2026, 10, 29));
    expect(second).toEqual(first);
    const n = db.prepare('SELECT COUNT(*) AS n FROM transactions').get() as unknown as { n: number };
    expect(n.n).toBe(first.transactions);
  });
});
