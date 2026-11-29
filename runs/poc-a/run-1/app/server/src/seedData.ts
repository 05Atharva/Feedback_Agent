import { type Db, inTransaction } from './db.js';
import { insertBudget } from './repositories/budgets.js';
import { insertCategory } from './repositories/categories.js';
import { insertTransaction } from './repositories/transactions.js';
import type { TxType } from './types.js';

const EXPENSE_CATEGORIES: [string, string][] = [
  ['Groceries', '#22c55e'],
  ['Rent', '#6366f1'],
  ['Utilities', '#f59e0b'],
  ['Dining Out', '#ef4444'],
  ['Transport', '#0ea5e9'],
  ['Entertainment', '#a855f7'],
  ['Health', '#14b8a6'],
  ['Shopping', '#ec4899'],
  ['Subscriptions', '#64748b'],
];

const INCOME_CATEGORIES: [string, string][] = [
  ['Salary', '#16a34a'],
  ['Freelance', '#0891b2'],
  ['Interest', '#ca8a04'],
];

/** Small deterministic PRNG so the demo data looks the same on every run. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number): string => String(n).padStart(2, '0');

export interface SeedResult {
  categories: number;
  transactions: number;
  budgets: number;
}

/**
 * Replaces all data in `db` with demo data covering the six months ending with the month of
 * `today` (the current month plus the five before it).
 */
export function seedDatabase(db: Db, today: Date = new Date()): SeedResult {
  const rand = mulberry32(20240229);
  const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)] as T;
  const between = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
  const cents = (lo: number, hi: number): number => between(lo * 100, hi * 100 - 1);

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth(); // 0-based
  const todayDay = today.getDate();

  return inTransaction(db, () => {
    db.exec('DELETE FROM budgets; DELETE FROM transactions; DELETE FROM categories;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('budgets', 'transactions', 'categories')");

    const ids = new Map<string, number>();
    const type = new Map<string, TxType>();
    for (const [name, color] of EXPENSE_CATEGORIES) {
      ids.set(name, insertCategory(db, { name, type: 'expense', color }).id);
      type.set(name, 'expense');
    }
    for (const [name, color] of INCOME_CATEGORIES) {
      ids.set(name, insertCategory(db, { name, type: 'income', color }).id);
      type.set(name, 'income');
    }

    let transactions = 0;
    const add = (
      offset: number,
      day: number,
      category: string,
      description: string,
      amountCents: number,
      notes: string | null = null,
    ): void => {
      const d = new Date(todayYear, todayMonth - offset, 1);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      let dayOfMonth = Math.min(day, lastDay);
      if (offset === 0) dayOfMonth = Math.min(dayOfMonth, todayDay);
      insertTransaction(db, {
        type: type.get(category) as TxType,
        amountCents,
        categoryId: ids.get(category) as number,
        date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(dayOfMonth)}`,
        description,
        notes,
      });
      transactions++;
    };

    for (let offset = 5; offset >= 0; offset--) {
      add(offset, 1, 'Salary', 'Monthly salary - Acme Corp', 520000, 'Direct deposit');
      if (offset % 2 === 1) add(offset, 15, 'Freelance', 'Website project for Oakwood Studio', cents(450, 900), 'Invoice paid');
      add(offset, 28, 'Interest', 'Savings account interest', between(1800, 2600));

      add(offset, 3, 'Rent', 'Rent payment', 145000, 'Paid by bank transfer');
      add(offset, 9, 'Utilities', 'Electricity bill', cents(55, 95));
      add(offset, 11, 'Utilities', 'Internet - FiberNet', 5999);
      add(offset, 8, 'Subscriptions', 'Streaming service', 1599);
      add(offset, 12, 'Subscriptions', 'Music subscription', 1099);

      for (const day of [5, 12, 19, 26]) {
        add(offset, day, 'Groceries', pick(['Whole Foods Market', 'Trader Joe\'s', 'Farmers market', 'Safeway']), cents(48, 118));
      }
      for (const day of [6, 17]) {
        add(offset, day, 'Transport', pick(['Gas station', 'Metro card top-up', 'Ride share']), cents(18, 55));
      }
      add(offset, 14, 'Dining Out', pick(['Lunch with Sam', 'Pizza night', 'Coffee and bagels']), cents(14, 38));
      add(offset, 21, 'Entertainment', pick(['Cinema tickets', 'Concert tickets', 'Bowling night']), cents(24, 70));
      if (offset % 3 === 0) add(offset, 18, 'Health', 'Pharmacy', cents(12, 40), 'Prescription refill');
      if (offset % 2 === 0) add(offset, 23, 'Shopping', pick(['Running shoes', 'Bookstore', 'Home supplies']), cents(30, 120));
    }

    // A few memorable entries, including a comma, a quote and a note, in the current month.
    add(0, 2, 'Dining Out', "Dinner at Luigi's, downtown", 6240, 'Anniversary dinner');
    add(0, 7, 'Dining Out', 'Team lunch', 4875, 'Split with "the crew"');
    add(0, 10, 'Dining Out', 'Weekend brunch', 5500);
    add(0, 4, 'Transport', 'Monthly transit pass', 7500);

    const monthKey = `${todayYear}-${pad(todayMonth + 1)}`;
    const budgets: [string, number][] = [
      ['Groceries', 50000],
      ['Dining Out', 15000], // intentionally exceeded by the entries above
      ['Transport', 18000],
      ['Entertainment', 10000],
      ['Subscriptions', 4000],
    ];
    for (const [name, limitCents] of budgets) {
      insertBudget(db, { categoryId: ids.get(name) as number, month: monthKey, limitCents });
    }

    return { categories: ids.size, transactions, budgets: budgets.length };
  });
}
