import type { Db } from '../db.js';
import { listBudgetsWithProgress } from '../repositories/budgets.js';
import * as repo from '../repositories/summary.js';

export interface Summary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  byCategory: repo.CategoryTotal[];
  budgets: {
    budgetId: number;
    categoryId: number;
    limitCents: number;
    spentCents: number;
    percentUsed: number;
  }[];
}

export function getSummary(db: Db, month: string): Summary {
  const totals = repo.monthTotals(db, month);
  return {
    month,
    incomeCents: totals.incomeCents,
    expenseCents: totals.expenseCents,
    netCents: totals.incomeCents - totals.expenseCents,
    byCategory: repo.expenseByCategory(db, month),
    budgets: listBudgetsWithProgress(db, month).map((b) => ({
      budgetId: b.id,
      categoryId: b.categoryId,
      limitCents: b.limitCents,
      spentCents: b.spentCents,
      percentUsed: b.percentUsed,
    })),
  };
}

/** Returns the `count` months ending at `end` (inclusive), oldest first. */
export function monthRange(end: string, count: number): string[] {
  const [y, m] = end.split('-').map(Number) as [number, number];
  const endIndex = y * 12 + (m - 1);
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const index = endIndex - i;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    months.push(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`);
  }
  return months;
}

export function getTrend(db: Db, end: string, count: number): { month: string; incomeCents: number; expenseCents: number }[] {
  const months = monthRange(end, count);
  const totals = repo.totalsByMonth(db, months[0] as string, end);
  return months.map((month) => ({
    month,
    incomeCents: totals.get(month)?.incomeCents ?? 0,
    expenseCents: totals.get(month)?.expenseCents ?? 0,
  }));
}
