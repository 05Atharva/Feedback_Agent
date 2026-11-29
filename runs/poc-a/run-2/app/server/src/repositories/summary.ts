import type { DatabaseSync } from 'node:sqlite';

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

/** Returns the `count` consecutive months (YYYY-MM) ending at `end`, oldest first. */
export function monthRange(end: string, count: number): string[] {
  const [y, m] = end.split('-').map(Number) as [number, number];
  const endIndex = y * 12 + (m - 1);
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const idx = endIndex - i;
    const year = Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    months.push(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`);
  }
  return months;
}

export class SummaryRepository {
  constructor(private readonly db: DatabaseSync) {}

  totals(month: string): { incomeCents: number; expenseCents: number } {
    const rows = this.db
      .prepare(
        `SELECT type, SUM(amountCents) AS total FROM transactions
         WHERE substr(date, 1, 7) = ? GROUP BY type`,
      )
      .all(month) as unknown as { type: string; total: number }[];
    let incomeCents = 0;
    let expenseCents = 0;
    for (const r of rows) {
      if (r.type === 'income') incomeCents = r.total;
      else expenseCents = r.total;
    }
    return { incomeCents, expenseCents };
  }

  expenseByCategory(month: string): CategoryTotal[] {
    const rows = this.db
      .prepare(
        `SELECT c.id AS categoryId, c.name, c.color, SUM(t.amountCents) AS totalCents
         FROM transactions t JOIN categories c ON c.id = t.categoryId
         WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ?
         GROUP BY c.id HAVING SUM(t.amountCents) > 0`,
      )
      .all(month) as unknown as CategoryTotal[];
    return rows.sort((a, b) => {
      if (a.totalCents !== b.totalCents) return b.totalCents - a.totalCents;
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      if (an !== bn) return an < bn ? -1 : 1;
      return a.categoryId - b.categoryId;
    });
  }

  trend(end: string, count: number): TrendPoint[] {
    const months = monthRange(end, count);
    const first = months[0] as string;
    const last = months[months.length - 1] as string;
    const rows = this.db
      .prepare(
        `SELECT substr(date, 1, 7) AS month, type, SUM(amountCents) AS total
         FROM transactions WHERE substr(date, 1, 7) BETWEEN ? AND ?
         GROUP BY substr(date, 1, 7), type`,
      )
      .all(first, last) as unknown as { month: string; type: string; total: number }[];
    const byMonth = new Map<string, TrendPoint>(
      months.map((m) => [m, { month: m, incomeCents: 0, expenseCents: 0 }]),
    );
    for (const r of rows) {
      const point = byMonth.get(r.month);
      if (!point) continue;
      if (r.type === 'income') point.incomeCents = r.total;
      else point.expenseCents = r.total;
    }
    return months.map((m) => byMonth.get(m) as TrendPoint);
  }
}
