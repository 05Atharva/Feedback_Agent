import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db';
import { clearData, hasData, seedDatabase } from '../src/seed';
import { isValidDate, shiftMonth } from '../src/validation/common';

describe('seed', () => {
  const today = new Date(2026, 10, 29);

  it('creates realistic demo data relative to today', async () => {
    const db = openDatabase(':memory:');
    expect(hasData(db)).toBe(false);
    const result = seedDatabase(db, today);
    expect(hasData(db)).toBe(true);
    expect(result.categories).toBeGreaterThanOrEqual(8);
    expect(result.transactions).toBeGreaterThanOrEqual(60);

    const app = createApp(db, { clientDir: '/nonexistent', quiet: true });
    const cats = (await request(app).get('/api/categories')).body as { type: string }[];
    expect(new Set(cats.map((c) => c.type))).toEqual(new Set(['expense', 'income']));

    const trend = (await request(app).get('/api/summary/trend?end=2026-11&months=6')).body as {
      month: string;
      incomeCents: number;
      expenseCents: number;
    }[];
    expect(trend.map((t) => t.month)).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    for (const p of trend) {
      expect(p.incomeCents).toBeGreaterThan(0);
      expect(p.expenseCents).toBeGreaterThan(0);
    }

    const all = (await request(app).get('/api/transactions?pageSize=100&sort=date')).body.data as { date: string }[];
    expect(all.every((t) => isValidDate(t.date) && t.date <= '2026-11-29')).toBe(true);

    const budgets = (await request(app).get('/api/budgets?month=2026-11')).body as { percentUsed: number }[];
    expect(budgets.length).toBeGreaterThanOrEqual(3);
    expect(budgets.some((b) => b.percentUsed > 100)).toBe(true);
    expect(budgets.some((b) => b.percentUsed >= 85 && b.percentUsed <= 100)).toBe(true);
  });

  it('keeps all dates in the past when run early in the month and can be cleared', () => {
    const db = openDatabase(':memory:');
    seedDatabase(db, new Date(2026, 0, 2));
    const row = db.prepare('SELECT MAX(date) AS d FROM transactions').get() as unknown as { d: string };
    expect(row.d <= '2026-01-02').toBe(true);
    clearData(db);
    expect(hasData(db)).toBe(false);
    seedDatabase(db, today);
    expect(hasData(db)).toBe(true);
  });

  it('shiftMonth works across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 2)).toBe('2027-01');
    expect(shiftMonth('2026-03', -5)).toBe('2025-10');
  });
});
