import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { loadConfig } from './config.ts';
import { openDatabase } from './db.ts';
import { createRepositories } from './repositories/index.ts';
import type { EntryType } from './models.ts';

interface CategorySeed {
  key: string;
  name: string;
  type: EntryType;
  color: string;
}

const CATEGORIES: CategorySeed[] = [
  { key: 'salary', name: 'Salary', type: 'income', color: '#16a34a' },
  { key: 'freelance', name: 'Freelance', type: 'income', color: '#0d9488' },
  { key: 'interest', name: 'Interest', type: 'income', color: '#65a30d' },
  { key: 'rent', name: 'Rent', type: 'expense', color: '#7c3aed' },
  { key: 'groceries', name: 'Groceries', type: 'expense', color: '#22c55e' },
  { key: 'dining', name: 'Dining Out', type: 'expense', color: '#f97316' },
  { key: 'transport', name: 'Transport', type: 'expense', color: '#3b82f6' },
  { key: 'utilities', name: 'Utilities', type: 'expense', color: '#eab308' },
  { key: 'entertainment', name: 'Entertainment', type: 'expense', color: '#ec4899' },
  { key: 'health', name: 'Health', type: 'expense', color: '#ef4444' },
  { key: 'shopping', name: 'Shopping', type: 'expense', color: '#06b6d4' },
];

/** Small deterministic PRNG so the demo data has the same shape on every run. */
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

interface Plan {
  category: string;
  /** Per-month occurrences. */
  count: number;
  minCents: number;
  maxCents: number;
  descriptions: string[];
  /** Fixed day of month (otherwise random). */
  day?: number;
}

const EXPENSE_PLANS: Plan[] = [
  { category: 'rent', count: 1, minCents: 135000, maxCents: 135000, descriptions: ['Monthly rent'], day: 1 },
  {
    category: 'groceries',
    count: 5,
    minCents: 2800,
    maxCents: 12500,
    descriptions: ['Whole Foods', 'Trader Joe\'s', 'Farmers market', 'Costco run', 'Corner grocery'],
  },
  {
    category: 'dining',
    count: 4,
    minCents: 1400,
    maxCents: 7800,
    descriptions: ['Lunch with team', 'Pizza night', 'Coffee shop', 'Sushi dinner', 'Brunch'],
  },
  {
    category: 'transport',
    count: 3,
    minCents: 1500,
    maxCents: 6500,
    descriptions: ['Metro card top-up', 'Fuel', 'Ride share', 'Parking'],
  },
  {
    category: 'utilities',
    count: 2,
    minCents: 4500,
    maxCents: 11000,
    descriptions: ['Electricity bill', 'Internet', 'Water bill', 'Mobile plan'],
  },
  {
    category: 'entertainment',
    count: 2,
    minCents: 1200,
    maxCents: 5500,
    descriptions: ['Movie tickets', 'Streaming subscription', 'Concert', 'Video game'],
  },
  {
    category: 'health',
    count: 1,
    minCents: 2500,
    maxCents: 9000,
    descriptions: ['Pharmacy', 'Dentist copay', 'Gym membership'],
  },
  {
    category: 'shopping',
    count: 2,
    minCents: 2000,
    maxCents: 14000,
    descriptions: ['Clothing', 'Household items', 'Books', 'Headphones'],
  },
];

export interface SeedResult {
  categories: number;
  transactions: number;
  budgets: number;
}

/** Replaces all data with a realistic demo set spanning the last six months up to `today`. */
export function seedDatabase(db: DatabaseSync, today: Date = new Date()): SeedResult {
  const repos = createRepositories(db);
  const rand = mulberry32(20240607);
  const randInt = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
  const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)] as T;

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth(); // 0-based
  const todayDay = today.getDate();

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM transactions; DELETE FROM budgets; DELETE FROM categories;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('transactions', 'budgets', 'categories')");

    const ids = new Map<string, number>();
    for (const c of CATEGORIES) {
      ids.set(c.key, repos.categories.create({ name: c.name, type: c.type, color: c.color }).id);
    }

    const insert = (key: string, type: EntryType, date: string, cents: number, description: string): void => {
      repos.transactions.create({
        type,
        amountCents: cents,
        categoryId: ids.get(key) as number,
        date,
        description,
        notes: rand() < 0.2 ? 'Demo data' : null,
      });
    };

    let transactions = 0;
    const currentMonthSpend = new Map<string, number>();

    for (let offset = 5; offset >= 0; offset--) {
      const first = new Date(todayYear, todayMonth - offset, 1);
      const year = first.getFullYear();
      const month = first.getMonth();
      const isCurrent = offset === 0;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const maxDay = isCurrent ? todayDay : daysInMonth;
      const dateOf = (day: number): string => `${year}-${pad(month + 1)}-${pad(Math.min(day, maxDay))}`;

      insert('salary', 'income', dateOf(1), 420000, 'Monthly salary');
      transactions++;
      if (offset % 2 === 0 || rand() < 0.5) {
        insert('freelance', 'income', dateOf(randInt(5, 25)), randInt(30000, 90000), 'Freelance project payment');
        transactions++;
      }
      insert('interest', 'income', dateOf(Math.min(28, daysInMonth)), randInt(800, 2400), 'Savings interest');
      transactions++;

      for (const plan of EXPENSE_PLANS) {
        for (let i = 0; i < plan.count; i++) {
          const cents = randInt(plan.minCents, plan.maxCents);
          insert(plan.category, 'expense', dateOf(plan.day ?? randInt(1, daysInMonth)), cents, pick(plan.descriptions));
          transactions++;
          if (isCurrent) currentMonthSpend.set(plan.category, (currentMonthSpend.get(plan.category) ?? 0) + cents);
        }
      }
    }

    // Budgets for the current month: some comfortably under, some over.
    const month = `${todayYear}-${pad(todayMonth + 1)}`;
    const budgetPlans: Array<{ key: string; factor: number; fallback: number }> = [
      { key: 'groceries', factor: 1.6, fallback: 60000 },
      { key: 'transport', factor: 1.4, fallback: 20000 },
      { key: 'dining', factor: 0.7, fallback: 15000 },
      { key: 'entertainment', factor: 0.6, fallback: 8000 },
      { key: 'utilities', factor: 1.15, fallback: 15000 },
    ];
    let budgets = 0;
    for (const plan of budgetPlans) {
      const spent = currentMonthSpend.get(plan.key) ?? 0;
      const limit = spent > 0 ? Math.max(500, Math.round((spent * plan.factor) / 500) * 500) : plan.fallback;
      repos.budgets.create({ categoryId: ids.get(plan.key) as number, month, limitCents: limit });
      budgets++;
    }

    db.exec('COMMIT');
    return { categories: CATEGORIES.length, transactions, budgets };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const config = loadConfig();
  const db = openDatabase(config.dbPath);
  const result = seedDatabase(db);
  db.close();
  console.log(
    `Seeded ${config.dbPath}: ${result.categories} categories, ${result.transactions} transactions, ${result.budgets} budgets`,
  );
}
