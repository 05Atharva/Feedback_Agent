import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { csvField, formatCents } from '../src/util/csv.js';
import { isValidDate, isValidMonth, shiftMonth } from '../src/util/dates.js';
import { seedDatabase } from '../src/seed.js';
import { createTestContext } from './helpers.js';

describe('date helpers', () => {
  it('validates real calendar dates only', () => {
    for (const ok of ['2026-01-31', '2024-02-29', '2000-02-29', '0001-01-01']) expect(isValidDate(ok)).toBe(true);
    for (const bad of ['2026-02-30', '2026-04-31', '2023-02-29', '1900-02-29', '2026-00-10', '2026-13-01', '2026-01-00', '2026-1-1', '', '0000-01-01', '2026-01-01 ']) {
      expect(isValidDate(bad), bad).toBe(false);
    }
  });

  it('validates months and shifts across years', () => {
    expect(isValidMonth('2026-12')).toBe(true);
    expect(isValidMonth('2026-00')).toBe(false);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('0000-05')).toBe(false);
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-03', -23)).toBe('2024-04');
    expect(() => shiftMonth('bad', 1)).toThrow();
  });
});

describe('csv helpers', () => {
  it('quotes fields per RFC 4180', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "x"')).toBe('"say ""x"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\r\nb')).toBe('"a\r\nb"');
    expect(csvField(null)).toBe('');
    expect(csvField(7)).toBe('7');
  });

  it('formats cents with two decimals', () => {
    expect(formatCents(0)).toBe('0.00');
    expect(formatCents(5)).toBe('0.05');
    expect(formatCents(1250)).toBe('12.50');
    expect(formatCents(100000000)).toBe('1000000.00');
    expect(formatCents(-250)).toBe('-2.50');
  });
});

describe('seed', () => {
  const today = new Date(2026, 5, 15);

  it('inserts realistic demo data meeting the spec minimums', async () => {
    const { app, db } = createTestContext();
    const result = seedDatabase(db, { today });
    expect(result.seeded).toBe(true);
    expect(result.categories).toBeGreaterThanOrEqual(8);
    expect(result.transactions).toBeGreaterThanOrEqual(60);
    expect(result.budgets).toBeGreaterThanOrEqual(3);

    const cats = await request(app).get('/api/categories');
    expect(new Set(cats.body.map((c: { type: string }) => c.type))).toEqual(new Set(['expense', 'income']));
    const all = await request(app).get('/api/transactions?pageSize=100&sort=date');
    const dates: string[] = all.body.data.map((t: { date: string }) => t.date);
    expect(dates[0]!.slice(0, 7)).toBe('2026-01');
    expect(dates.at(-1)! <= '2026-06-15').toBe(true);
    expect(dates.some((d) => d.startsWith('2026-06'))).toBe(true);

    const budgets = await request(app).get('/api/budgets?month=2026-06');
    expect(budgets.body.length).toBeGreaterThanOrEqual(3);
    expect(budgets.body.some((b: { percentUsed: number }) => b.percentUsed > 100)).toBe(true);
    expect(budgets.body.some((b: { percentUsed: number }) => b.percentUsed >= 80 && b.percentUsed <= 100)).toBe(true);
  });

  it('skips when data exists and replaces it with reset', () => {
    const { db } = createTestContext();
    const first = seedDatabase(db, { today });
    const skipped = seedDatabase(db, { today });
    expect(skipped.seeded).toBe(false);
    const count = () => (db.prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number }).n;
    expect(count()).toBe(first.transactions);
    const again = seedDatabase(db, { today, reset: true });
    expect(again.seeded).toBe(true);
    expect(count()).toBe(again.transactions);
  });

  it('still produces valid data when run on the first day of a month', () => {
    const { db } = createTestContext();
    const result = seedDatabase(db, { today: new Date(2026, 2, 1) });
    expect(result.transactions).toBeGreaterThanOrEqual(60);
  });
});
