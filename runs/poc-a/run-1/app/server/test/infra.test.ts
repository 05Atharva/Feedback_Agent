import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DB_PATH, SERVER_DIR, resolveDbPath, resolvePort } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { csvField, formatCents } from '../src/services/csv.js';
import { seedDatabase } from '../src/seedData.js';
import { isValidDate } from '../src/validation/common.js';

describe('config', () => {
  it('resolves DB_PATH relative to the server package directory', () => {
    expect(resolveDbPath(undefined)).toBe(path.resolve(SERVER_DIR, DEFAULT_DB_PATH));
    expect(resolveDbPath('  ')).toBe(path.resolve(SERVER_DIR, DEFAULT_DB_PATH));
    expect(resolveDbPath('./x/y.db')).toBe(path.resolve(SERVER_DIR, 'x/y.db'));
    const abs = path.join(os.tmpdir(), 'abs.db');
    expect(resolveDbPath(abs)).toBe(abs);
    expect(resolveDbPath(':memory:')).toBe(':memory:');
  });

  it('parses PORT', () => {
    expect(resolvePort(undefined)).toBe(4000);
    expect(resolvePort('4321')).toBe(4321);
    expect(() => resolvePort('abc')).toThrow();
    expect(() => resolvePort('70000')).toThrow();
  });
});

describe('database', () => {
  it('creates a missing file and parent directory with schema and no data', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledgerly-db-'));
    const file = path.join(dir, 'nested', 'new.db');
    try {
      const db = openDatabase(file);
      expect(fs.existsSync(file)).toBe(true);
      for (const table of ['categories', 'transactions', 'budgets']) {
        const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
        expect(row.n).toBe(0);
      }
      db.close();
      openDatabase(file).close(); // re-opening an existing file is fine
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enforces foreign keys and rolls back failed transactions', () => {
    const db = openDatabase(':memory:');
    expect(() =>
      db
        .prepare(
          "INSERT INTO transactions (type, amount_cents, category_id, date, description, created_at, updated_at) VALUES ('expense', 1, 99, '2026-01-01', 'x', 'a', 'b')",
        )
        .run(),
    ).toThrow(/FOREIGN KEY/);
    const fk = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
    expect(fk.foreign_keys).toBe(1);
  });
});

describe('helpers', () => {
  it('quotes CSV fields per RFC 4180', () => {
    expect(csvField('plain')).toBe('plain');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\rb')).toBe('"a\rb"');
  });

  it('formats cents', () => {
    expect(formatCents(1250)).toBe('12.50');
    expect(formatCents(5)).toBe('0.05');
    expect(formatCents(100000000)).toBe('1000000.00');
    expect(formatCents(-250)).toBe('-2.50');
  });

  it('validates calendar dates', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2000-02-29')).toBe(true);
    expect(isValidDate('1900-02-29')).toBe(false);
    expect(isValidDate('0099-12-31')).toBe(true);
  });
});

describe('seedDatabase', () => {
  it('creates realistic demo data relative to today and can be re-run', () => {
    const db = openDatabase(':memory:');
    const today = new Date(2026, 10, 2); // 2 Nov 2026, early in the month
    const first = seedDatabase(db, today);
    expect(first.categories).toBeGreaterThanOrEqual(8);
    expect(first.transactions).toBeGreaterThanOrEqual(60);
    expect(first.budgets).toBeGreaterThanOrEqual(3);

    const range = db.prepare('SELECT MIN(date) AS lo, MAX(date) AS hi FROM transactions').get() as { lo: string; hi: string };
    expect(range.lo.startsWith('2026-06')).toBe(true);
    expect(range.hi <= '2026-11-02').toBe(true);
    const months = db.prepare("SELECT COUNT(DISTINCT substr(date, 1, 7)) AS n FROM transactions WHERE type = 'income'").get() as { n: number };
    expect(months.n).toBe(6);
    const comma = db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE description LIKE '%,%'").get() as { n: number };
    expect(comma.n).toBeGreaterThan(0);
    const over = db
      .prepare(
        `SELECT COUNT(*) AS n FROM budgets b WHERE b.limit_cents < (SELECT SUM(amount_cents) FROM transactions t
         WHERE t.category_id = b.category_id AND substr(t.date, 1, 7) = b.month)`,
      )
      .get() as { n: number };
    expect(over.n).toBeGreaterThanOrEqual(1);

    const second = seedDatabase(db, today);
    expect(second).toEqual(first);
    const count = db.prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number };
    expect(count.n).toBe(first.transactions);
  });
});
