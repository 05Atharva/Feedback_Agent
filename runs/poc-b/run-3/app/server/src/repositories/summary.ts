import type { DatabaseSync } from 'node:sqlite';
import { monthBounds, monthRange } from '../months.ts';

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
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  totals(month: string): MonthTotals {
    const { start, end } = monthBounds(month);
    const rows = this.db
      .prepare('SELECT type, SUM(amount_cents) AS total FROM transactions WHERE date >= ? AND date <= ? GROUP BY type')
      .all(start, end) as unknown as Array<{ type: string; total: number }>;
    const totals: MonthTotals = { incomeCents: 0, expenseCents: 0 };
    for (const r of rows) {
      if (r.type === 'income') totals.incomeCents = r.total;
      else if (r.type === 'expense') totals.expenseCents = r.total;
    }
    return totals;
  }

  expenseByCategory(month: string): CategoryTotal[] {
    const { start, end } = monthBounds(month);
    const rows = this.db
      .prepare(
        `SELECT c.id, c.name, c.color, SUM(t.amount_cents) AS total
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
         GROUP BY c.id
         HAVING total > 0
         ORDER BY total DESC, c.name_key, c.id`,
      )
      .all(start, end) as unknown as Array<{ id: number; name: string; color: string; total: number }>;
    return rows.map((r) => ({ categoryId: r.id, name: r.name, color: r.color, totalCents: r.total }));
  }

  /** Zero-filled monthly totals for `count` months ending at `end`, oldest first. */
  trend(end: string, count: number): Array<{ month: string; incomeCents: number; expenseCents: number }> {
    const months = monthRange(end, count);
    const first = months[0] as string;
    const rows = this.db
      .prepare(
        `SELECT substr(date, 1, 7) AS month, type, SUM(amount_cents) AS total
         FROM transactions WHERE date >= ? AND date <= ?
         GROUP BY month, type`,
      )
      .all(monthBounds(first).start, monthBounds(end).end) as unknown as Array<{
      month: string;
      type: string;
      total: number;
    }>;
    const byMonth = new Map<string, MonthTotals>(months.map((m) => [m, { incomeCents: 0, expenseCents: 0 }]));
    for (const r of rows) {
      const bucket = byMonth.get(r.month);
      if (!bucket) continue;
      if (r.type === 'income') bucket.incomeCents = r.total;
      else if (r.type === 'expense') bucket.expenseCents = r.total;
    }
    return months.map((month) => ({ month, ...(byMonth.get(month) as MonthTotals) }));
  }
}
