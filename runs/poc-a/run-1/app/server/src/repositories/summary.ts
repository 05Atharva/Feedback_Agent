import type { Db } from '../db.js';

export interface MonthTotals {
  incomeCents: number;
  expenseCents: number;
}

export function monthTotals(db: Db, month: string): MonthTotals {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents END), 0) AS incomeCents,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents END), 0) AS expenseCents
       FROM transactions WHERE substr(date, 1, 7) = ?`,
    )
    .get(month) as unknown as MonthTotals;
  return { incomeCents: row.incomeCents, expenseCents: row.expenseCents };
}

export interface CategoryTotal {
  categoryId: number;
  name: string;
  color: string;
  totalCents: number;
}

export function expenseByCategory(db: Db, month: string): CategoryTotal[] {
  return db
    .prepare(
      `SELECT c.id AS categoryId, c.name AS name, c.color AS color, SUM(t.amount_cents) AS totalCents
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ?
       GROUP BY c.id HAVING SUM(t.amount_cents) > 0
       ORDER BY totalCents DESC, lower(c.name), c.id`,
    )
    .all(month) as unknown as CategoryTotal[];
}

/** Totals per month for the inclusive month range [first, last]; months without data are absent. */
export function totalsByMonth(db: Db, first: string, last: string): Map<string, MonthTotals> {
  const rows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents END), 0) AS incomeCents,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents END), 0) AS expenseCents
       FROM transactions WHERE substr(date, 1, 7) BETWEEN ? AND ? GROUP BY month`,
    )
    .all(first, last) as unknown as (MonthTotals & { month: string })[];
  return new Map(rows.map((r) => [r.month, { incomeCents: r.incomeCents, expenseCents: r.expenseCents }]));
}
