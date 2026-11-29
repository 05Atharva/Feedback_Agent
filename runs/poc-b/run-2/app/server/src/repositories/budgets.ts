import type { Db } from '../db';
import { nowIso } from '../db';
import type { Budget, BudgetWithProgress } from '../types';

interface Row {
  id: number;
  category_id: number;
  month: string;
  limit_cents: number;
  created_at: string;
  updated_at: string;
}

const toBudget = (r: Row): Budget => ({
  id: r.id,
  categoryId: r.category_id,
  month: r.month,
  limitCents: r.limit_cents,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const percentOf = (spent: number, limit: number): number =>
  Math.round((spent / limit) * 1000) / 10;

export class BudgetRepository {
  constructor(private readonly db: Db) {}

  get(id: number): Budget | undefined {
    const row = this.db.prepare('SELECT * FROM budgets WHERE id = ?').get(id) as unknown as
      Row | undefined;
    return row ? toBudget(row) : undefined;
  }

  findByCategoryAndMonth(categoryId: number, month: string): Budget | undefined {
    const row = this.db
      .prepare('SELECT * FROM budgets WHERE category_id = ? AND month = ?')
      .get(categoryId, month) as unknown as Row | undefined;
    return row ? toBudget(row) : undefined;
  }

  listWithProgress(month: string): BudgetWithProgress[] {
    const rows = this.db
      .prepare(
        `SELECT b.*, c.name AS category_name, c.color AS category_color,
                COALESCE((SELECT SUM(t.amount_cents) FROM transactions t
                          WHERE t.category_id = b.category_id AND t.type = 'expense'
                            AND substr(t.date, 1, 7) = b.month), 0) AS spent_cents
         FROM budgets b JOIN categories c ON c.id = b.category_id
         WHERE b.month = ?
         ORDER BY c.name COLLATE NOCASE ASC, b.id ASC`,
      )
      .all(month) as unknown as (Row & {
      category_name: string;
      category_color: string;
      spent_cents: number;
    })[];
    return rows.map((r) => ({
      ...toBudget(r),
      categoryName: r.category_name,
      categoryColor: r.category_color,
      spentCents: r.spent_cents,
      remainingCents: r.limit_cents - r.spent_cents,
      percentUsed: percentOf(r.spent_cents, r.limit_cents),
    }));
  }

  create(input: { categoryId: number; month: string; limitCents: number }): Budget {
    const ts = nowIso();
    const res = this.db
      .prepare(
        'INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(input.categoryId, input.month, input.limitCents, ts, ts);
    return this.get(Number(res.lastInsertRowid)) as Budget;
  }

  updateLimit(id: number, limitCents: number): Budget | undefined {
    this.db
      .prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?')
      .run(limitCents, nowIso(), id);
    return this.get(id);
  }

  delete(id: number): boolean {
    return Number(this.db.prepare('DELETE FROM budgets WHERE id = ?').run(id).changes) > 0;
  }
}
