import { Router } from 'express';
import { BudgetRepository } from '../repositories/budgets.js';
import { SummaryRepository } from '../repositories/summary.js';
import { parseMonthQuery, parseTrendQuery } from '../validation.js';

export function summaryRoutes(summary: SummaryRepository, budgets: BudgetRepository): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const month = parseMonthQuery(req.query);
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
    const { end, months } = parseTrendQuery(req.query);
    res.json(summary.trend(end, months));
  });

  return router;
}
