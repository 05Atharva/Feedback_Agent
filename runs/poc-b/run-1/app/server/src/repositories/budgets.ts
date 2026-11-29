import { Db, nowIso } from '../db.js';
import { Budget, BudgetWithProgress } from '../types.js';
import { monthEnd, monthStart } from '../util/dates.js';

interface BudgetRow {
  id: number;
  category_id: number;
  month: string;
  limit_cents: number;
  created_at: string;
  updated_at: string;
}

interface ProgressRow extends BudgetRow {
  category_name: string;
  category_color: string;
  spent_cents: number;
}

const toBudget = (r: BudgetRow): Budget => ({
  id: r.id,
  categoryId: r.category_id,
  month: r.month,
  limitCents: r.limit_cents,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const percentUsed = (spentCents: number, limitCents: number): number =>
  Math.round((spentCents / limitCents) * 1000) / 10;

export function createBudgetRepository(db: Db) {
  const SELECT = 'SELECT id, category_id, month, limit_cents, created_at, updated_at FROM budgets';

  function getById(id: number): Budget | undefined {
    const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as unknown as BudgetRow | undefined;
    return row ? toBudget(row) : undefined;
  }

  function findByCategoryAndMonth(categoryId: number, month: string): Budget | undefined {
    const row = db
      .prepare(`${SELECT} WHERE category_id = ? AND month = ?`)
      .get(categoryId, month) as unknown as BudgetRow | undefined;
    return row ? toBudget(row) : undefined;
  }

  function listWithProgress(month: string): BudgetWithProgress[] {
    const rows = db
      .prepare(
        `SELECT b.id, b.category_id, b.month, b.limit_cents, b.created_at, b.updated_at,
                c.name AS category_name, c.color AS category_color,
                COALESCE((SELECT SUM(t.amount_cents) FROM transactions t
                          WHERE t.category_id = b.category_id AND t.type = 'expense'
                            AND t.date >= ? AND t.date <= ?), 0) AS spent_cents
         FROM budgets b JOIN categories c ON c.id = b.category_id
         WHERE b.month = ?
         ORDER BY c.name COLLATE NOCASE ASC, b.id ASC`,
      )
      .all(monthStart(month), monthEnd(month), month) as unknown as ProgressRow[];
    return rows.map((r) => ({
      ...toBudget(r),
      categoryName: r.category_name,
      categoryColor: r.category_color,
      spentCents: r.spent_cents,
      remainingCents: r.limit_cents - r.spent_cents,
      percentUsed: percentUsed(r.spent_cents, r.limit_cents),
    }));
  }

  function create(input: { categoryId: number; month: string; limitCents: number }): Budget {
    const now = nowIso();
    const result = db
      .prepare(
        'INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(input.categoryId, input.month, input.limitCents, now, now);
    return getById(Number(result.lastInsertRowid))!;
  }

  function updateLimit(id: number, limitCents: number): Budget {
    db.prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?').run(
      limitCents,
      nowIso(),
      id,
    );
    return getById(id)!;
  }

  function remove(id: number): void {
    db.prepare('DELETE FROM budgets WHERE id = ?').run(id);
  }

  return { getById, findByCategoryAndMonth, listWithProgress, create, updateLimit, remove };
}

export type BudgetRepository = ReturnType<typeof createBudgetRepository>;
