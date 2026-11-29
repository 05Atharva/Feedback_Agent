import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/connection.js';
import { clearData, hasData, seedDatabase } from '../src/seedData.js';
import { csvField, formatAmount } from '../src/csv.js';

function count(db: ReturnType<typeof openDatabase>, table: string): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as unknown as { n: number }).n;
}

describe('seedDatabase', () => {
  it('creates realistic demo data relative to today with an over-budget category', async () => {
    const db = openDatabase(':memory:');
    expect(hasData(db)).toBe(false);
    const today = new Date('2026-07-09T12:00:00Z');
    const summary = seedDatabase(db, today);
    expect(hasData(db)).toBe(true);
    expect(summary.categories).toBeGreaterThanOrEqual(8);
    expect(summary.transactions).toBeGreaterThanOrEqual(60);
    expect(summary.budgets).toBeGreaterThanOrEqual(3);
    expect(count(db, 'transactions')).toBe(summary.transactions);

    const types = db.prepare('SELECT DISTINCT type FROM categories').all() as unknown as { type: string }[];
    expect(types).toHaveLength(2);
    const colors = db.prepare('SELECT DISTINCT color FROM categories').all();
    expect(colors).toHaveLength(summary.categories);

    const range = db.prepare('SELECT MIN(date) AS lo, MAX(date) AS hi FROM transactions').get() as unknown as { lo: string; hi: string };
    expect(range.lo.startsWith('2026-02')).toBe(true);
    expect(range.hi <= '2026-07-09').toBe(true);

    const api = request(createApp(db, { staticDir: '/none' }));
    const budgets = await api.get('/api/budgets?month=2026-07');
    expect(budgets.body.length).toBe(summary.budgets);
    expect(budgets.body.some((b: { remainingCents: number }) => b.remainingCents < 0)).toBe(true);
    const trend = await api.get('/api/summary/trend?end=2026-07');
    expect(trend.body.every((m: { expenseCents: number }) => m.expenseCents > 0)).toBe(true);
  });

  it('can be cleared and re-seeded', () => {
    const db = openDatabase(':memory:');
    seedDatabase(db, new Date('2026-01-01T00:00:00Z'));
    clearData(db);
    expect(hasData(db)).toBe(false);
    expect(seedDatabase(db, new Date('2026-01-01T00:00:00Z')).transactions).toBeGreaterThanOrEqual(60);
  });

  it('rolls back when seeding fails midway', () => {
    const db = openDatabase(':memory:');
    seedDatabase(db, new Date('2026-05-05T00:00:00Z'));
    const before = count(db, 'transactions');
    expect(() => seedDatabase(db, new Date('2026-05-05T00:00:00Z'))).toThrow();
    expect(count(db, 'transactions')).toBe(before);
  });
});

describe('csv helpers', () => {
  it('quotes only when needed', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\rb')).toBe('"a\rb"');
    expect(csvField('')).toBe('');
  });

  it('formats cents with two decimals', () => {
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(5)).toBe('0.05');
    expect(formatAmount(1250)).toBe('12.50');
    expect(formatAmount(100000000)).toBe('1000000.00');
  });
});
