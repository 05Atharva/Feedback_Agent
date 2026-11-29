import { openDatabase, resolveDbPath } from './db';
import type { Db } from './db';
import { BudgetRepository } from './repositories/budgets';
import { CategoryRepository } from './repositories/categories';
import { TransactionRepository } from './repositories/transactions';
import type { TxType } from './types';
import { shiftMonth } from './validation/common';

/** Small deterministic PRNG so the demo data is reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CategorySpec {
  name: string;
  type: TxType;
  color: string;
}

const CATEGORIES: CategorySpec[] = [
  { name: 'Salary', type: 'income', color: '#16a34a' },
  { name: 'Freelance', type: 'income', color: '#0d9488' },
  { name: 'Interest', type: 'income', color: '#65a30d' },
  { name: 'Housing', type: 'expense', color: '#2563eb' },
  { name: 'Groceries', type: 'expense', color: '#22c55e' },
  { name: 'Dining Out', type: 'expense', color: '#f97316' },
  { name: 'Transport', type: 'expense', color: '#8b5cf6' },
  { name: 'Utilities', type: 'expense', color: '#eab308' },
  { name: 'Entertainment', type: 'expense', color: '#ec4899' },
  { name: 'Health', type: 'expense', color: '#ef4444' },
  { name: 'Shopping', type: 'expense', color: '#06b6d4' },
];

/** Expense generators: [category, descriptions, min cents, max cents, per-month count range]. */
const EXPENSE_PLANS: [string, string[], number, number, [number, number]][] = [
  [
    'Groceries',
    ['Whole Foods', "Trader Joe's", 'Farmers market', 'Costco run', 'Corner store'],
    1800,
    14500,
    [6, 8],
  ],
  [
    'Dining Out',
    ['Lunch with team', 'Pizza night', 'Coffee shop', 'Thai takeout', 'Brunch'],
    900,
    6500,
    [4, 6],
  ],
  ['Transport', ['Metro card top-up', 'Gas station', 'Ride share', 'Parking'], 600, 5500, [3, 5]],
  ['Utilities', ['Electricity bill', 'Internet', 'Water bill', 'Mobile plan'], 3500, 11000, [2, 3]],
  [
    'Entertainment',
    ['Movie tickets', 'Streaming subscription', 'Concert', 'Board game cafe'],
    1200,
    9500,
    [2, 4],
  ],
  ['Health', ['Pharmacy', 'Dentist copay', 'Gym membership'], 1500, 8500, [1, 2]],
  ['Shopping', ['Running shoes', 'Books', 'Home supplies', 'Headphones'], 2500, 15000, [1, 3]],
];

const pad = (n: number): string => String(n).padStart(2, '0');

export function hasData(db: Db): boolean {
  const row = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM categories) + (SELECT COUNT(*) FROM transactions) +
              (SELECT COUNT(*) FROM budgets) AS n`,
    )
    .get() as unknown as { n: number };
  return row.n > 0;
}

export function clearData(db: Db): void {
  db.exec('DELETE FROM budgets; DELETE FROM transactions; DELETE FROM categories;');
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('budgets','transactions','categories')");
}

export interface SeedResult {
  categories: number;
  transactions: number;
  budgets: number;
}

/** Inserts demo data covering the six months ending with the month of `today`. */
export function seedDatabase(db: Db, today: Date = new Date()): SeedResult {
  const rand = mulberry32(20240607);
  const between = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)] as T;

  const categories = new CategoryRepository(db);
  const transactions = new TransactionRepository(db);
  const budgets = new BudgetRepository(db);

  const currentMonth = `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
  const todayDay = today.getDate();
  const ids = new Map<string, number>();
  let txCount = 0;
  let budgetCount = 0;

  db.exec('BEGIN');
  try {
    for (const c of CATEGORIES) ids.set(c.name, categories.create(c).id);
    const idOf = (name: string): number => ids.get(name) as number;

    const add = (
      type: TxType,
      category: string,
      month: string,
      day: number,
      amountCents: number,
      description: string,
      notes: string | null = null,
    ): void => {
      const maxDay = month === currentMonth ? todayDay : 28;
      const d = Math.max(1, Math.min(day, maxDay));
      transactions.create({
        type,
        amountCents,
        categoryId: idOf(category),
        date: `${month}-${pad(d)}`,
        description,
        notes,
      });
      txCount++;
    };

    for (let i = 5; i >= 0; i--) {
      const month = shiftMonth(currentMonth, -i);
      add('income', 'Salary', month, 1, 520000, 'Monthly salary', 'Direct deposit');
      add('expense', 'Housing', month, 1, 145000, 'Rent', 'Paid by bank transfer');
      if (rand() < 0.6) {
        add(
          'income',
          'Freelance',
          month,
          between(8, 24),
          between(30000, 120000),
          'Freelance project payment',
        );
      }
      add('income', 'Interest', month, 15, between(800, 2200), 'Savings account interest');
      for (const [category, descriptions, lo, hi, [minN, maxN]] of EXPENSE_PLANS) {
        const n = between(minN, maxN);
        for (let k = 0; k < n; k++) {
          const note = rand() < 0.15 ? 'Includes a "special" item, see receipt' : null;
          add(
            'expense',
            category,
            month,
            between(2, 27),
            between(lo, hi),
            pick(descriptions),
            note,
          );
        }
      }
    }

    // Budgets for the current month: one clearly over, one near its limit, others comfortable.
    const spent = (name: string): number =>
      (
        db
          .prepare(
            `SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions
             WHERE category_id = ? AND type = 'expense' AND substr(date, 1, 7) = ?`,
          )
          .get(idOf(name), currentMonth) as unknown as { s: number }
      ).s;
    const roundUp = (cents: number): number => Math.max(100, Math.ceil(cents / 100) * 100);
    const plans: [string, number][] = [
      ['Groceries', roundUp(spent('Groceries') * 0.8)],
      ['Dining Out', roundUp(spent('Dining Out') / 0.93)],
      ['Transport', roundUp(spent('Transport') * 2)],
      ['Entertainment', roundUp(spent('Entertainment') * 1.6)],
      ['Housing', 145000],
    ];
    for (const [name, limitCents] of plans) {
      budgets.create({
        categoryId: idOf(name),
        month: currentMonth,
        limitCents,
      });
      budgetCount++;
    }
    // A previous-month budget so the month selector shows data there too.
    budgets.create({
      categoryId: idOf('Groceries'),
      month: shiftMonth(currentMonth, -1),
      limitCents: 60000,
    });
    budgetCount++;

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return {
    categories: CATEGORIES.length,
    transactions: txCount,
    budgets: budgetCount,
  };
}

function main(): void {
  const reset = process.argv.includes('--reset');
  const db = openDatabase(resolveDbPath());
  if (hasData(db)) {
    if (!reset) {
      console.log(
        'Database already contains data; nothing seeded. Use "npm run seed -- --reset" to replace it.',
      );
      db.close();
      return;
    }
    clearData(db);
  }
  const result = seedDatabase(db);
  console.log(
    `Seeded ${result.categories} categories, ${result.transactions} transactions, ${result.budgets} budgets.`,
  );
  db.close();
}

if (require.main === module) main();
