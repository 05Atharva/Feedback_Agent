import type { DatabaseSync } from 'node:sqlite';
import { compareByName } from '../validation/common.js';

export interface Budget {
  id: number;
  categoryId: number;
  month: string;
  limitCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetWithProgress extends Budget {
  categoryName: string;
  categoryColor: string;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
}

interface BudgetRow {
  id: number;
  category_id: number;
  month: string;
  limit_cents: number;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, category_id, month, limit_cents, created_at, updated_at';

function toBudget(row: BudgetRow): Budget {
  return {
    id: row.id,
    categoryId: row.category_id,
    month: row.month,
    limitCents: row.limit_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** percentUsed rounded to one decimal place. */
export function percentUsed(spentCents: number, limitCents: number): number {
  return Math.round((spentCents * 1000) / limitCents) / 10;
}

export function getBudget(db: DatabaseSync, id: number): Budget | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM budgets WHERE id = ?`).get(id) as unknown as BudgetRow | undefined;
  return row ? toBudget(row) : undefined;
}

export function budgetExists(db: DatabaseSync, categoryId: number, month: string): boolean {
  return db.prepare('SELECT 1 AS x FROM budgets WHERE category_id = ? AND month = ?').get(categoryId, month) !== undefined;
}

export function insertBudget(
  db: DatabaseSync,
  input: { categoryId: number; month: string; limitCents: number },
): Budget {
  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(input.categoryId, input.month, input.limitCents, now, now);
  return getBudget(db, Number(result.lastInsertRowid)) as Budget;
}

export function updateBudgetLimit(db: DatabaseSync, id: number, limitCents: number): Budget | undefined {
  db.prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?').run(
    limitCents,
    new Date().toISOString(),
    id,
  );
  return getBudget(db, id);
}

export function deleteBudget(db: DatabaseSync, id: number): boolean {
  return Number(db.prepare('DELETE FROM budgets WHERE id = ?').run(id).changes) > 0;
}

/** Budgets of a month with spending progress, sorted by category name (case-insensitive), then id. */
export function listBudgetsWithProgress(db: DatabaseSync, month: string): BudgetWithProgress[] {
  const rows = db
    .prepare(
      `SELECT b.id, b.category_id, b.month, b.limit_cents, b.created_at, b.updated_at,
              c.name AS category_name, c.color AS category_color,
              COALESCE((
                SELECT SUM(t.amount_cents) FROM transactions t
                WHERE t.category_id = b.category_id AND t.type = 'expense'
                  AND t.date >= ? AND t.date <= ?
              ), 0) AS spent_cents
       FROM budgets b JOIN categories c ON c.id = b.category_id
       WHERE b.month = ?`,
    )
    .all(`${month}-01`, `${month}-31`, month) as unknown as (BudgetRow & {
    category_name: string;
    category_color: string;
    spent_cents: number;
  })[];
  return rows
    .map((r) => ({
      ...toBudget(r),
      categoryName: r.category_name,
      categoryColor: r.category_color,
      spentCents: r.spent_cents,
      remainingCents: r.limit_cents - r.spent_cents,
      percentUsed: percentUsed(r.spent_cents, r.limit_cents),
    }))
    .sort((a, b) => compareByName({ name: a.categoryName, id: a.id }, { name: b.categoryName, id: b.id }));
}
