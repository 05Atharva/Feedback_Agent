import { Router } from 'express';
import type { Repositories } from '../repositories/index.ts';
import { validateMonthQuery, validateTrendQuery } from '../validation/budgets.ts';

export function summaryRouter({ summary, budgets }: Repositories): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const month = validateMonthQuery(req.query);
    const totals = summary.totals(month);
    res.json({
      month,
      incomeCents: totals.incomeCents,
      expenseCents: totals.expenseCents,
      netCents: totals.incomeCents - totals.expenseCents,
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
    const { end, months } = validateTrendQuery(req.query);
    res.json(summary.trend(end, months));
  });

  return router;
}
