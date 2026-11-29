import type { DatabaseSync } from 'node:sqlite';
import { CategoryRepository } from './repositories/categories.js';
import { TransactionRepository } from './repositories/transactions.js';
import { BudgetRepository } from './repositories/budgets.js';
import { monthRange } from './repositories/summary.js';
import type { EntryType } from './types.js';

const CATEGORIES: { name: string; type: EntryType; color: string }[] = [
  { name: 'Salary', type: 'income', color: '#16a34a' },
  { name: 'Freelance', type: 'income', color: '#0d9488' },
  { name: 'Interest', type: 'income', color: '#65a30d' },
  { name: 'Rent', type: 'expense', color: '#4f46e5' },
  { name: 'Groceries', type: 'expense', color: '#22c55e' },
  { name: 'Dining Out', type: 'expense', color: '#f97316' },
  { name: 'Transport', type: 'expense', color: '#0ea5e9' },
  { name: 'Utilities', type: 'expense', color: '#eab308' },
  { name: 'Entertainment', type: 'expense', color: '#ec4899' },
  { name: 'Health', type: 'expense', color: '#ef4444' },
  { name: 'Shopping', type: 'expense', color: '#8b5cf6' },
];

/** Small deterministic PRNG so seeded data is reproducible. */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

interface Template {
  category: string;
  type: EntryType;
  count: number;
  min: number;
  max: number;
  descriptions: string[];
}

const TEMPLATES: Template[] = [
  { category: 'Groceries', type: 'expense', count: 5, min: 4500, max: 14500, descriptions: ['Whole Foods', 'Trader Joe\'s', 'Farmers market', 'Costco run', 'Corner store'] },
  { category: 'Dining Out', type: 'expense', count: 3, min: 1800, max: 4800, descriptions: ['Lunch with team', 'Pizza night', 'Coffee and bagel', 'Sushi dinner'] },
  { category: 'Transport', type: 'expense', count: 3, min: 1200, max: 5500, descriptions: ['Gas station', 'Metro card top-up', 'Ride share', 'Parking'] },
  { category: 'Entertainment', type: 'expense', count: 2, min: 900, max: 3500, descriptions: ['Movie tickets', 'Streaming subscription', 'Concert ticket', 'Board game'] },
  { category: 'Health', type: 'expense', count: 1, min: 1500, max: 6000, descriptions: ['Pharmacy', 'Dentist copay', 'Gym membership'] },
  { category: 'Shopping', type: 'expense', count: 1, min: 2500, max: 9000, descriptions: ['New running shoes', 'Home supplies', 'Book order', 'Winter jacket'] },
];

export interface SeedSummary {
  categories: number;
  transactions: number;
  budgets: number;
}

export function hasData(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM categories) + (SELECT COUNT(*) FROM transactions)
            + (SELECT COUNT(*) FROM budgets) AS n`,
    )
    .get() as unknown as { n: number };
  return row.n > 0;
}

export function clearData(db: DatabaseSync): void {
  db.exec('DELETE FROM budgets; DELETE FROM transactions; DELETE FROM categories;');
}

function isoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Inserts demo data: categories, ~14 transactions per month for the six months ending at the
 * month of `today`, and budgets for the current month (Dining Out deliberately over budget).
 * Dates in the current month are clamped so none lies after `today`.
 */
export function seedDatabase(db: DatabaseSync, today: Date = new Date()): SeedSummary {
  const categories = new CategoryRepository(db);
  const transactions = new TransactionRepository(db);
  const budgets = new BudgetRepository(db);
  const rand = makeRandom(20260101);

  const currentMonth = today.toISOString().slice(0, 7);
  const todayDay = today.getUTCDate();
  const months = monthRange(currentMonth, 6);

  db.exec('BEGIN');
  try {
    const ids = new Map<string, number>();
    for (const c of CATEGORIES) ids.set(c.name, categories.create(c).id);
    const idOf = (name: string): number => ids.get(name) as number;

    let txCount = 0;
    const add = (
      month: string,
      day: number,
      type: EntryType,
      category: string,
      amountCents: number,
      description: string,
      notes: string | null = null,
    ): void => {
      const [y, m] = month.split('-').map(Number) as [number, number];
      const clamped = month === currentMonth ? Math.min(day, todayDay) : day;
      transactions.create({
        type,
        amountCents,
        categoryId: idOf(category),
        date: isoDate(y, m, clamped),
        description,
        notes,
      });
      txCount++;
    };

    for (const month of months) {
      add(month, 1, 'income', 'Salary', 520000, 'Monthly salary', 'Direct deposit');
      add(month, 2, 'expense', 'Rent', 145000, 'Apartment rent');
      add(month, 5, 'expense', 'Utilities', 8000 + Math.floor(rand() * 7000), 'Electricity and water');
      add(month, 6, 'expense', 'Utilities', 5999, 'Internet and phone');
      if (rand() < 0.6) {
        add(month, 15, 'income', 'Freelance', 30000 + Math.floor(rand() * 40000), 'Freelance project', 'Invoice paid');
      }
      add(month, 28, 'income', 'Interest', 1200 + Math.floor(rand() * 800), 'Savings interest');
      for (const t of TEMPLATES) {
        for (let i = 0; i < t.count; i++) {
          const day = 3 + Math.floor(rand() * 25);
          const amount = t.min + Math.floor(rand() * (t.max - t.min));
          const description = t.descriptions[Math.floor(rand() * t.descriptions.length)] as string;
          add(month, day, t.type, t.category, amount, description);
        }
      }
    }
    // A large dinner in the current month pushes Dining Out over its budget.
    add(currentMonth, 12, 'expense', 'Dining Out', 12500, 'Anniversary dinner', 'Tasting menu, "chef\'s table", wine pairing');

    const budgetSpecs: [string, number][] = [
      ['Groceries', 60000],
      ['Dining Out', 15000],
      ['Transport', 20000],
      ['Entertainment', 10000],
      ['Utilities', 20000],
    ];
    for (const [name, limitCents] of budgetSpecs) {
      budgets.create({ categoryId: idOf(name), month: currentMonth, limitCents });
    }
    db.exec('COMMIT');
    return { categories: CATEGORIES.length, transactions: txCount, budgets: budgetSpecs.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
