import type { DatabaseSync } from 'node:sqlite';
import { monthBounds, percentUsed } from '../months.ts';
import type { Budget, BudgetWithProgress } from '../models.ts';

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

const COLUMNS = 'id, category_id, month, limit_cents, created_at, updated_at';

export class BudgetRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  find(id: number): Budget | undefined {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM budgets WHERE id = ?`).get(id) as unknown as
      | BudgetRow
      | undefined;
    return row ? toBudget(row) : undefined;
  }

  findByCategoryAndMonth(categoryId: number, month: string): Budget | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM budgets WHERE category_id = ? AND month = ?`)
      .get(categoryId, month) as unknown as BudgetRow | undefined;
    return row ? toBudget(row) : undefined;
  }

  listWithProgress(month: string): BudgetWithProgress[] {
    const { start, end } = monthBounds(month);
    const rows = this.db
      .prepare(
        `SELECT b.id, b.category_id, b.month, b.limit_cents, b.created_at, b.updated_at,
                c.name AS category_name, c.color AS category_color,
                COALESCE((SELECT SUM(t.amount_cents) FROM transactions t
                          WHERE t.category_id = b.category_id AND t.type = 'expense'
                            AND t.date >= ? AND t.date <= ?), 0) AS spent_cents
         FROM budgets b JOIN categories c ON c.id = b.category_id
         WHERE b.month = ?
         ORDER BY c.name_key, b.id`,
      )
      .all(start, end, month) as unknown as ProgressRow[];
    return rows.map((r) => ({
      ...toBudget(r),
      categoryName: r.category_name,
      categoryColor: r.category_color,
      spentCents: r.spent_cents,
      remainingCents: r.limit_cents - r.spent_cents,
      percentUsed: percentUsed(r.spent_cents, r.limit_cents),
    }));
  }

  create(input: { categoryId: number; month: string; limitCents: number }): Budget {
    const now = new Date().toISOString();
    const result = this.db
      .prepare('INSERT INTO budgets (category_id, month, limit_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(input.categoryId, input.month, input.limitCents, now, now);
    return this.find(Number(result.lastInsertRowid)) as Budget;
  }

  updateLimit(id: number, limitCents: number): Budget {
    this.db
      .prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?')
      .run(limitCents, new Date().toISOString(), id);
    return this.find(id) as Budget;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM budgets WHERE id = ?').run(id);
  }
}
