import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { loadConfig } from './config.js';
import { openDatabase, withTransaction } from './db/connection.js';
import { insertBudget } from './repositories/budgets.js';
import { insertCategory } from './repositories/categories.js';
import { insertTransaction } from './repositories/transactions.js';
import { addMonths, daysInMonth } from './validation/common.js';

export interface SeedResult {
  categories: number;
  transactions: number;
  budgets: number;
}

/** Small deterministic PRNG so demo data looks the same on every run for a given day. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EXPENSE_CATEGORIES = [
  { name: 'Groceries', color: '#22c55e' },
  { name: 'Rent', color: '#6366f1' },
  { name: 'Utilities', color: '#0ea5e9' },
  { name: 'Transport', color: '#f59e0b' },
  { name: 'Dining Out', color: '#ef4444' },
  { name: 'Entertainment', color: '#a855f7' },
  { name: 'Health', color: '#14b8a6' },
  { name: 'Shopping', color: '#ec4899' },
];

const INCOME_CATEGORIES = [
  { name: 'Salary', color: '#16a34a' },
  { name: 'Freelance', color: '#0284c7' },
  { name: 'Interest', color: '#ca8a04' },
];

interface Plan {
  category: string;
  type: 'expense' | 'income';
  days: number[];
  min: number;
  max: number;
  descriptions: string[];
  notes?: (string | null)[];
}

const range = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let d = from; d <= to; d += step) out.push(d);
  return out;
};

const PLANS: Plan[] = [
  { category: 'Salary', type: 'income', days: [1], min: 420000, max: 420000, descriptions: ['Monthly salary'] },
  { category: 'Interest', type: 'income', days: [15], min: 900, max: 2400, descriptions: ['Savings interest'] },
  { category: 'Rent', type: 'expense', days: [3], min: 135000, max: 135000, descriptions: ['Apartment rent'] },
  { category: 'Utilities', type: 'expense', days: [8], min: 6000, max: 6000, descriptions: ['Internet and phone'] },
  { category: 'Utilities', type: 'expense', days: [12], min: 7500, max: 14500, descriptions: ['Electricity bill', 'Water and gas'] },
  {
    category: 'Groceries',
    type: 'expense',
    days: range(2, 30, 4),
    min: 3800,
    max: 13500,
    descriptions: ['Weekly groceries', 'Farmers market', 'Supermarket run', 'Bakery and dairy'],
    notes: [null, null, 'Bought in bulk, used a coupon', null],
  },
  {
    category: 'Transport',
    type: 'expense',
    days: [5, 11, 19, 26],
    min: 1500,
    max: 5500,
    descriptions: ['Metro card top-up', 'Fuel', 'Ride share', 'Parking'],
  },
  {
    category: 'Dining Out',
    type: 'expense',
    days: [4, 9, 14, 18, 23, 28],
    min: 1400,
    max: 7200,
    descriptions: ['Lunch with team', 'Coffee shop', 'Pizza night', 'Sushi, takeaway', 'Brunch'],
    notes: [null, 'Split with friends', null, 'Tip included "extra"', null],
  },
  {
    category: 'Entertainment',
    type: 'expense',
    days: [7, 21],
    min: 1200,
    max: 4800,
    descriptions: ['Movie tickets', 'Streaming subscription', 'Concert', 'Board game cafe'],
  },
  { category: 'Health', type: 'expense', days: [16], min: 2000, max: 9000, descriptions: ['Pharmacy', 'Gym membership', 'Dentist copay'] },
  { category: 'Shopping', type: 'expense', days: [10, 24], min: 2500, max: 12000, descriptions: ['Clothes', 'Home goods', 'Books', 'Headphones'] },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function monthOf(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/**
 * Replaces all data in the database with realistic demo data relative to `today`:
 * 11 categories, transactions across the last 6 months, and budgets for the
 * current (and previous) month with at least one over budget.
 */
export function seedDatabase(db: DatabaseSync, today: Date = new Date()): SeedResult {
  const currentMonth = monthOf(today);
  const todayStr = `${currentMonth}-${pad2(today.getDate())}`;
  const rand = mulberry32(today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate());
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
  const amount = (min: number, max: number): number => {
    const raw = min + Math.floor(rand() * (max - min + 1));
    return min === max ? min : Math.round(raw / 5) * 5 || min;
  };

  return withTransaction(db, () => {
    db.exec('DELETE FROM budgets; DELETE FROM transactions; DELETE FROM categories;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('budgets', 'transactions', 'categories')");

    const ids = new Map<string, number>();
    for (const c of EXPENSE_CATEGORIES) ids.set(c.name, insertCategory(db, { ...c, type: 'expense' }).id);
    for (const c of INCOME_CATEGORIES) ids.set(c.name, insertCategory(db, { ...c, type: 'income' }).id);

    const spent = new Map<string, number>();
    let transactions = 0;
    const add = (
      category: string,
      type: 'expense' | 'income',
      date: string,
      amountCents: number,
      description: string,
      notes: string | null,
    ): void => {
      insertTransaction(db, {
        type,
        amountCents,
        categoryId: ids.get(category) as number,
        date,
        description,
        notes,
      });
      transactions++;
      if (type === 'expense') {
        const key = `${date.slice(0, 7)}|${category}`;
        spent.set(key, (spent.get(key) ?? 0) + amountCents);
      }
    };

    for (let offset = -5; offset <= 0; offset++) {
      const month = addMonths(currentMonth, offset);
      const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
      const lastDay = daysInMonth(y, m);
      for (const plan of PLANS) {
        for (const day of plan.days) {
          const date = `${month}-${pad2(Math.min(day, lastDay))}`;
          if (date > todayStr) continue;
          const notes = plan.notes ? (pick(plan.notes) ?? null) : null;
          add(plan.category, plan.type, date, amount(plan.min, plan.max), pick(plan.descriptions), notes);
        }
      }
      // A freelance payment in every other month.
      if (offset % 2 === 0) {
        const date = `${month}-${pad2(Math.min(20, lastDay))}`;
        if (date <= todayStr) add('Freelance', 'income', date, amount(30000, 90000), 'Website project payment', 'Invoice paid, net 30');
      }
    }

    // Guarantee spending today so the current month's dining budget can be shown over its limit.
    add('Dining Out', 'expense', todayStr, 6420, 'Team dinner', 'Birthday celebration, 8 people');

    const budgets: [string, number][] = [
      ['Groceries', 70000],
      ['Transport', 20000],
      ['Entertainment', 15000],
      ['Utilities', 25000],
    ];
    const diningSpent = spent.get(`${currentMonth}|Dining Out`) ?? 0;
    budgets.push(['Dining Out', Math.max(1, Math.floor(diningSpent * 0.8))]);
    for (const [category, limitCents] of budgets) {
      insertBudget(db, { categoryId: ids.get(category) as number, month: currentMonth, limitCents });
    }
    const previous = addMonths(currentMonth, -1);
    const previousBudgets: [string, number][] = [
      ['Groceries', 65000],
      ['Dining Out', 30000],
      ['Entertainment', 12000],
    ];
    for (const [category, limitCents] of previousBudgets) {
      insertBudget(db, { categoryId: ids.get(category) as number, month: previous, limitCents });
    }

    return {
      categories: ids.size,
      transactions,
      budgets: budgets.length + previousBudgets.length,
    };
  });
}

function main(): void {
  const { dbPath } = loadConfig();
  const db = openDatabase(dbPath);
  try {
    const result = seedDatabase(db);
    console.log(
      `Seeded ${path.basename(dbPath)}: ${result.categories} categories, ${result.transactions} transactions, ${result.budgets} budgets (existing data was replaced).`,
    );
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
