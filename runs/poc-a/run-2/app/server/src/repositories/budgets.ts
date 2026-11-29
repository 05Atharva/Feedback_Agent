import type { DatabaseSync } from 'node:sqlite';
import { conflict } from '../errors.js';
import { insertedId, isUniqueViolation } from '../db/sql.js';
import type { Budget, BudgetWithProgress } from '../types.js';
import type { BudgetInput } from '../validation/budget.js';

const COLUMNS = 'id, categoryId, month, limitCents, createdAt, updatedAt';

/** percentUsed = spent / limit * 100, rounded to one decimal place. */
export function percentUsed(spentCents: number, limitCents: number): number {
  return Math.round((spentCents / limitCents) * 1000) / 10;
}

export class BudgetRepository {
  constructor(private readonly db: DatabaseSync) {}

  get(id: number): Budget | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM budgets WHERE id = ?`).get(id) as
      | Budget
      | undefined;
  }

  listWithProgress(month: string): BudgetWithProgress[] {
    const rows = this.db
      .prepare(
        `SELECT b.id, b.categoryId, b.month, b.limitCents, b.createdAt, b.updatedAt,
                c.name AS categoryName, c.color AS categoryColor,
                COALESCE((
                  SELECT SUM(t.amountCents) FROM transactions t
                  WHERE t.categoryId = b.categoryId AND t.type = 'expense'
                    AND substr(t.date, 1, 7) = b.month
                ), 0) AS spentCents
         FROM budgets b JOIN categories c ON c.id = b.categoryId
         WHERE b.month = ?`,
      )
      .all(month) as unknown as (Budget & {
      categoryName: string;
      categoryColor: string;
      spentCents: number;
    })[];
    return rows
      .map((r) => ({
        ...r,
        remainingCents: r.limitCents - r.spentCents,
        percentUsed: percentUsed(r.spentCents, r.limitCents),
      }))
      .sort((a, b) => {
        const an = a.categoryName.toLowerCase();
        const bn = b.categoryName.toLowerCase();
        if (an !== bn) return an < bn ? -1 : 1;
        return a.id - b.id;
      });
  }

  create(input: BudgetInput): Budget {
    const now = new Date().toISOString();
    try {
      const result = this.db
        .prepare(
          'INSERT INTO budgets (categoryId, month, limitCents, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)',
        )
        .run(input.categoryId, input.month, input.limitCents, now, now);
      return this.get(insertedId(result)) as Budget;
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw conflict('A budget for this category and month already exists');
      }
      throw err;
    }
  }

  updateLimit(id: number, limitCents: number): Budget {
    this.db
      .prepare('UPDATE budgets SET limitCents = ?, updatedAt = ? WHERE id = ?')
      .run(limitCents, new Date().toISOString(), id);
    return this.get(id) as Budget;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM budgets WHERE id = ?').run(id);
  }
}
