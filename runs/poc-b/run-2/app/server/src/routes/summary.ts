import { Router } from 'express';
import { percentOf } from '../repositories/budgets';
import type { BudgetRepository } from '../repositories/budgets';
import type { SummaryRepository } from '../repositories/summary';
import type { Summary } from '../types';
import { parseMonthQuery, parseTrendQuery } from '../validation/budgets';

export function summaryRouter(summary: SummaryRepository, budgets: BudgetRepository): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const month = parseMonthQuery(req.query);
    const totals = summary.totalsForMonth(month);
    const body: Summary = {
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
        percentUsed: percentOf(b.spentCents, b.limitCents),
      })),
    };
    res.json(body);
  });

  router.get('/trend', (req, res) => {
    const { end, months } = parseTrendQuery(req.query);
    res.json(summary.trend(end, months));
  });

  return router;
}
