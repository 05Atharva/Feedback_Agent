import { Db, nowIso } from './db.js';
import { shiftMonth } from './util/dates.js';

export interface SeedOptions {
  /** Reference "today" (defaults to the current date). */
  today?: Date;
  /** Delete existing data before inserting. Without it, seeding is skipped when data exists. */
  reset?: boolean;
}

export interface SeedResult {
  seeded: boolean;
  categories: number;
  transactions: number;
  budgets: number;
}

const EXPENSE_CATEGORIES = [
  { name: 'Groceries', color: '#22c55e' },
  { name: 'Rent', color: '#6366f1' },
  { name: 'Dining Out', color: '#f97316' },
  { name: 'Transport', color: '#0ea5e9' },
  { name: 'Utilities', color: '#eab308' },
  { name: 'Entertainment', color: '#ec4899' },
  { name: 'Health', color: '#ef4444' },
  { name: 'Shopping', color: '#8b5cf6' },
];
const INCOME_CATEGORIES = [
  { name: 'Salary', color: '#14b8a6' },
  { name: 'Freelance', color: '#84cc16' },
  { name: 'Interest', color: '#06b6d4' },
];

interface Template {
  category: string;
  descriptions: string[];
  min: number;
  max: number;
  /** Number of transactions per month. */
  perMonth: number;
}

const EXPENSE_TEMPLATES: Template[] = [
  {
    category: 'Groceries',
    descriptions: ['Farmers market', 'Weekly groceries', 'Supermarket run', 'Bakery and deli'],
    min: 3500,
    max: 14000,
    perMonth: 4,
  },
  {
    category: 'Dining Out',
    descriptions: ['Lunch with team', 'Pizza night', 'Coffee shop', 'Sushi dinner', 'Brunch'],
    min: 1200,
    max: 6500,
    perMonth: 3,
  },
  {
    category: 'Transport',
    descriptions: ['Metro card top-up', 'Fuel', 'Ride share', 'Parking'],
    min: 800,
    max: 5500,
    perMonth: 2,
  },
  {
    category: 'Entertainment',
    descriptions: ['Cinema tickets', 'Streaming subscription', 'Concert', 'Board game'],
    min: 900,
    max: 7000,
    perMonth: 1,
  },
  {
    category: 'Shopping',
    descriptions: ['New sneakers', 'Home supplies', 'Books', 'Headphones'],
    min: 2000,
    max: 12000,
    perMonth: 1,
  },
  {
    category: 'Health',
    descriptions: ['Pharmacy', 'Dentist copay', 'Gym membership'],
    min: 1500,
    max: 6000,
    perMonth: 1,
  },
];

/** Small deterministic PRNG so demo data is reproducible. */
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

export function seedDatabase(db: Db, options: SeedOptions = {}): SeedResult {
  const today = options.today ?? new Date();
  const existing = db.prepare('SELECT COUNT(*) AS n FROM categories').get() as unknown as {
    n: number;
  };
  if (existing.n > 0 && !options.reset) {
    return { seeded: false, categories: 0, transactions: 0, budgets: 0 };
  }

  const rand = mulberry32(20260101);
  const randInt = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
  const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)]!;

  const currentMonth = `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
  const todayDay = today.getDate();
  const now = nowIso();

  db.exec('BEGIN');
  try {
    if (options.reset) {
      db.exec('DELETE FROM budgets; DELETE FROM transactions; DELETE FROM categories;');
      db.exec("DELETE FROM sqlite_sequence WHERE name IN ('budgets', 'transactions', 'categories')");
    }

    const categoryIds = new Map<string, number>();
    const insertCategory = db.prepare(
      'INSERT INTO categories (name, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    );
    for (const [list, type] of [
      [EXPENSE_CATEGORIES, 'expense'],
      [INCOME_CATEGORIES, 'income'],
    ] as const) {
      for (const c of list) {
        const r = insertCategory.run(c.name, type, c.color, now, now);
        categoryIds.set(c.name, Number(r.lastInsertRowid));
      }
    }

    const insertTx = db.prepare(
      `INSERT INTO transactions (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    let txCount = 0;
    const addTx = (
      type: 'expense' | 'income',
      category: string,
      month: string,
      day: number,
      description: string,
      amountCents: number,
      notes: string | null = null,
    ): void => {
      insertTx.run(
        type,
        amountCents,
        categoryIds.get(category)!,
        `${month}-${pad(day)}`,
        description,
        notes,
        now,
        now,
      );
      txCount++;
    };

    for (let offset = -5; offset <= 0; offset++) {
      const month = shiftMonth(currentMonth, offset);
      const isCurrent = offset === 0;
      const maxDay = isCurrent ? todayDay : 28;
      const day = (preferred: number): number => Math.min(preferred, maxDay);

      addTx('income', 'Salary', month, 1, 'Monthly salary', 520000);
      addTx('expense', 'Rent', month, 1, 'Apartment rent', 145000, 'Paid by bank transfer');
      if (!isCurrent || todayDay >= 5) {
        addTx('expense', 'Utilities', month, day(5), 'Electricity and water', randInt(7500, 12500));
      }
      if (offset % 2 === 0) {
        addTx('income', 'Freelance', month, day(randInt(8, 20)), 'Freelance design project', randInt(40000, 90000), 'Invoice paid');
      }
      if (!isCurrent || todayDay >= 15) {
        addTx('income', 'Interest', month, day(15), 'Savings account interest', randInt(800, 2200));
      }
      for (const t of EXPENSE_TEMPLATES) {
        for (let i = 0; i < t.perMonth; i++) {
          addTx('expense', t.category, month, randInt(1, maxDay), pick(t.descriptions), randInt(t.min, t.max));
        }
      }
    }

    // Budgets for the current month: one over, one near its limit, one comfortable.
    const spentRow = db.prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS s FROM transactions
       WHERE category_id = ? AND type = 'expense' AND date >= ? AND date <= ?`,
    );
    const spent = (category: string, month: string): number =>
      (spentRow.get(categoryIds.get(category)!, `${month}-01`, `${month}-31`) as unknown as { s: number }).s;
    const insertBudget = db.prepare(
      'INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    );
    let budgetCount = 0;
    const addBudget = (category: string, month: string, limitCents: number): void => {
      insertBudget.run(categoryIds.get(category)!, month, Math.max(1000, limitCents), now, now);
      budgetCount++;
    };
    const roundTo = (n: number, step: number): number => Math.max(step, Math.round(n / step) * step);

    addBudget('Groceries', currentMonth, roundTo(spent('Groceries', currentMonth) * 0.8, 1000)); // over
    addBudget('Dining Out', currentMonth, roundTo(spent('Dining Out', currentMonth) / 0.9, 500)); // near limit
    addBudget('Transport', currentMonth, roundTo(spent('Transport', currentMonth) * 2.5, 1000)); // comfortable
    addBudget('Entertainment', currentMonth, roundTo(spent('Entertainment', currentMonth) * 1.8, 1000));
    addBudget('Rent', currentMonth, 150000);
    const previous = shiftMonth(currentMonth, -1);
    addBudget('Groceries', previous, roundTo(spent('Groceries', previous) * 1.1, 1000));
    addBudget('Dining Out', previous, roundTo(spent('Dining Out', previous) * 1.3, 1000));

    db.exec('COMMIT');
    return {
      seeded: true,
      categories: EXPENSE_CATEGORIES.length + INCOME_CATEGORIES.length,
      transactions: txCount,
      budgets: budgetCount,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
