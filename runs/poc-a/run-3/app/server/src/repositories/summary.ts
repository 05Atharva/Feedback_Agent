import type { DatabaseSync } from 'node:sqlite';
import { addMonths } from '../validation/common.js';
import { listBudgetsWithProgress } from './budgets.js';

export interface Summary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  byCategory: { categoryId: number; name: string; color: string; totalCents: number }[];
  budgets: {
    budgetId: number;
    categoryId: number;
    limitCents: number;
    spentCents: number;
    percentUsed: number;
  }[];
}

export interface TrendPoint {
  month: string;
  incomeCents: number;
  expenseCents: number;
}

export function getSummary(db: DatabaseSync, month: string): Summary {
  const from = `${month}-01`;
  const to = `${month}-31`;
  const totals = db
    .prepare('SELECT type, SUM(amount_cents) AS total FROM transactions WHERE date >= ? AND date <= ? GROUP BY type')
    .all(from, to) as unknown as { type: string; total: number }[];
  const incomeCents = totals.find((t) => t.type === 'income')?.total ?? 0;
  const expenseCents = totals.find((t) => t.type === 'expense')?.total ?? 0;

  const categories = db
    .prepare(
      `SELECT c.id AS category_id, c.name, c.color, SUM(t.amount_cents) AS total
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
       GROUP BY c.id`,
    )
    .all(from, to) as unknown as { category_id: number; name: string; color: string; total: number }[];
  const byCategory = categories
    .filter((c) => c.total > 0)
    .map((c) => ({ categoryId: c.category_id, name: c.name, color: c.color, totalCents: c.total }))
    .sort((a, b) => {
      if (b.totalCents !== a.totalCents) return b.totalCents - a.totalCents;
      const la = a.name.toLowerCase();
      const lb = b.name.toLowerCase();
      if (la !== lb) return la < lb ? -1 : 1;
      return a.categoryId - b.categoryId;
    });

  const budgets = listBudgetsWithProgress(db, month).map((b) => ({
    budgetId: b.id,
    categoryId: b.categoryId,
    limitCents: b.limitCents,
    spentCents: b.spentCents,
    percentUsed: b.percentUsed,
  }));

  return { month, incomeCents, expenseCents, netCents: incomeCents - expenseCents, byCategory, budgets };
}

/** `months` consecutive months ending at `end`, oldest first, zero-filled. */
export function getTrend(db: DatabaseSync, end: string, months: number): TrendPoint[] {
  const start = addMonths(end, -(months - 1));
  const rows = db
    .prepare(
      `SELECT substr(date, 1, 7) AS month, type, SUM(amount_cents) AS total
       FROM transactions WHERE date >= ? AND date <= ?
       GROUP BY substr(date, 1, 7), type`,
    )
    .all(`${start}-01`, `${end}-31`) as unknown as { month: string; type: string; total: number }[];
  const points: TrendPoint[] = [];
  for (let i = 0; i < months; i++) {
    const month = addMonths(start, i);
    const income = rows.find((r) => r.month === month && r.type === 'income')?.total ?? 0;
    const expense = rows.find((r) => r.month === month && r.type === 'expense')?.total ?? 0;
    points.push({ month, incomeCents: income, expenseCents: expense });
  }
  return points;
}
