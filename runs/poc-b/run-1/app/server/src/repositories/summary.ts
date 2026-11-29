import { Db } from '../db.js';
import { monthEnd, monthStart, shiftMonth } from '../util/dates.js';

export interface CategoryTotal {
  categoryId: number;
  name: string;
  color: string;
  totalCents: number;
}

export interface TrendPoint {
  month: string;
  incomeCents: number;
  expenseCents: number;
}

export function createSummaryRepository(db: Db) {
  function totals(month: string): { incomeCents: number; expenseCents: number } {
    const rows = db
      .prepare(
        `SELECT type, SUM(amount_cents) AS total FROM transactions
         WHERE date >= ? AND date <= ? GROUP BY type`,
      )
      .all(monthStart(month), monthEnd(month)) as unknown as { type: string; total: number }[];
    const sum = (type: string): number => rows.find((r) => r.type === type)?.total ?? 0;
    return { incomeCents: sum('income'), expenseCents: sum('expense') };
  }

  function expenseByCategory(month: string): CategoryTotal[] {
    const rows = db
      .prepare(
        `SELECT c.id, c.name, c.color, SUM(t.amount_cents) AS total
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
         GROUP BY c.id HAVING total > 0
         ORDER BY total DESC, c.name COLLATE NOCASE ASC, c.id ASC`,
      )
      .all(monthStart(month), monthEnd(month)) as unknown as {
      id: number;
      name: string;
      color: string;
      total: number;
    }[];
    return rows.map((r) => ({ categoryId: r.id, name: r.name, color: r.color, totalCents: r.total }));
  }

  function trend(end: string, months: number): TrendPoint[] {
    const first = shiftMonth(end, -(months - 1));
    const points = new Map<string, TrendPoint>();
    for (let i = 0; i < months; i++) {
      const month = shiftMonth(first, i);
      points.set(month, { month, incomeCents: 0, expenseCents: 0 });
    }
    const rows = db
      .prepare(
        `SELECT substr(date, 1, 7) AS month, type, SUM(amount_cents) AS total
         FROM transactions WHERE date >= ? AND date <= ? GROUP BY month, type`,
      )
      .all(monthStart(first), monthEnd(end)) as unknown as {
      month: string;
      type: string;
      total: number;
    }[];
    for (const r of rows) {
      const point = points.get(r.month);
      if (!point) continue;
      if (r.type === 'income') point.incomeCents = r.total;
      else point.expenseCents = r.total;
    }
    return [...points.values()];
  }

  return { totals, expenseByCategory, trend };
}

export type SummaryRepository = ReturnType<typeof createSummaryRepository>;
