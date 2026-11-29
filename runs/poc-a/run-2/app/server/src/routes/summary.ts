import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { BudgetRepository } from '../repositories/budgets.js';
import { SummaryRepository } from '../repositories/summary.js';
import { validateMonthQuery } from '../validation/budget.js';
import { validateTrendQuery } from '../validation/summary.js';
import type { Input } from '../validation/primitives.js';

export function summaryRouter(db: DatabaseSync): Router {
  const summary = new SummaryRepository(db);
  const budgets = new BudgetRepository(db);
  const router = Router();

  router.get('/', (req, res) => {
    const month = validateMonthQuery(req.query as Input);
    const { incomeCents, expenseCents } = summary.totals(month);
    res.json({
      month,
      incomeCents,
      expenseCents,
      netCents: incomeCents - expenseCents,
      byCategory: summary.expenseByCategory(month),
      budgets: budgets.listWithProgress(month).map((b) => ({
        budgetId: b.id,
        categoryId: b.categoryId,
        limitCents: b.limitCents,
        spentCents: b.spentCents,
        percentUsed: b.percentUsed,
      })),
    });
  });

  router.get('/trend', (req, res) => {
    const { end, months } = validateTrendQuery(req.query as Input);
    res.json(summary.trend(end, months));
  });

  return router;
}
