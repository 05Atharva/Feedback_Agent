import type { Db } from '../db.js';
import type { Budget, BudgetWithProgress } from '../types.js';

const COLUMNS = `b.id, b.category_id AS categoryId, b.month, b.limit_cents AS limitCents,
  b.created_at AS createdAt, b.updated_at AS updatedAt`;

export function getBudget(db: Db, id: number): Budget | undefined {
  return db.prepare(`SELECT ${COLUMNS} FROM budgets b WHERE b.id = ?`).get(id) as unknown as Budget | undefined;
}

export function findBudget(db: Db, categoryId: number, month: string): Budget | undefined {
  return db
    .prepare(`SELECT ${COLUMNS} FROM budgets b WHERE b.category_id = ? AND b.month = ?`)
    .get(categoryId, month) as unknown as Budget | undefined;
}

export function insertBudget(db: Db, v: { categoryId: number; month: string; limitCents: number }): Budget {
  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(v.categoryId, v.month, v.limitCents, now, now);
  return getBudget(db, Number(result.lastInsertRowid)) as Budget;
}

export function updateBudgetLimit(db: Db, id: number, limitCents: number): Budget {
  db.prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?').run(
    limitCents,
    new Date().toISOString(),
    id,
  );
  return getBudget(db, id) as Budget;
}

export function deleteBudget(db: Db, id: number): void {
  db.prepare('DELETE FROM budgets WHERE id = ?').run(id);
}

interface ProgressRow extends Budget {
  categoryName: string;
  categoryColor: string;
  spentCents: number;
}

export function listBudgetsWithProgress(db: Db, month: string): BudgetWithProgress[] {
  const rows = db
    .prepare(
      `SELECT ${COLUMNS}, c.name AS categoryName, c.color AS categoryColor,
         COALESCE((SELECT SUM(t.amount_cents) FROM transactions t
                   WHERE t.category_id = b.category_id AND t.type = 'expense'
                     AND substr(t.date, 1, 7) = b.month), 0) AS spentCents
       FROM budgets b JOIN categories c ON c.id = b.category_id
       WHERE b.month = ?
       ORDER BY lower(c.name), b.id`,
    )
    .all(month) as unknown as ProgressRow[];
  return rows.map((r) => ({
    ...r,
    remainingCents: r.limitCents - r.spentCents,
    percentUsed: Math.round((r.spentCents / r.limitCents) * 1000) / 10,
  }));
}
