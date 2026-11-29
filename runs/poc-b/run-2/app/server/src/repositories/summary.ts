import type { Db } from '../db';
import type { TrendPoint } from '../types';
import { shiftMonth } from '../validation/common';

export interface MonthTotals {
  incomeCents: number;
  expenseCents: number;
}

export interface CategoryTotal {
  categoryId: number;
  name: string;
  color: string;
  totalCents: number;
}

export class SummaryRepository {
  constructor(private readonly db: Db) {}

  totalsForMonth(month: string): MonthTotals {
    const rows = this.db
      .prepare(
        `SELECT type, SUM(amount_cents) AS total FROM transactions
         WHERE substr(date, 1, 7) = ? GROUP BY type`,
      )
      .all(month) as unknown as { type: string; total: number }[];
    const out: MonthTotals = { incomeCents: 0, expenseCents: 0 };
    for (const r of rows) {
      if (r.type === 'income') out.incomeCents = r.total;
      else out.expenseCents = r.total;
    }
    return out;
  }

  expenseByCategory(month: string): CategoryTotal[] {
    const rows = this.db
      .prepare(
        `SELECT c.id AS category_id, c.name AS name, c.color AS color, SUM(t.amount_cents) AS total
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ?
         GROUP BY c.id
         HAVING total > 0
         ORDER BY total DESC, c.name COLLATE NOCASE ASC, c.id ASC`,
      )
      .all(month) as unknown as {
      category_id: number;
      name: string;
      color: string;
      total: number;
    }[];
    return rows.map((r) => ({
      categoryId: r.category_id,
      name: r.name,
      color: r.color,
      totalCents: r.total,
    }));
  }

  trend(end: string, months: number): TrendPoint[] {
    const start = shiftMonth(end, -(months - 1));
    const rows = this.db
      .prepare(
        `SELECT substr(date, 1, 7) AS month, type, SUM(amount_cents) AS total
         FROM transactions
         WHERE substr(date, 1, 7) BETWEEN ? AND ?
         GROUP BY month, type`,
      )
      .all(start, end) as unknown as {
      month: string;
      type: string;
      total: number;
    }[];
    const points = new Map<string, TrendPoint>();
    for (let i = 0; i < months; i++) {
      const m = shiftMonth(start, i);
      points.set(m, { month: m, incomeCents: 0, expenseCents: 0 });
    }
    for (const r of rows) {
      const p = points.get(r.month);
      if (!p) continue;
      if (r.type === 'income') p.incomeCents = r.total;
      else p.expenseCents = r.total;
    }
    return [...points.values()];
  }
}
