import { Router } from 'express';
import { isUniqueViolation } from '../db.ts';
import { conflict, notFound, validationError } from '../errors.ts';
import type { Repositories } from '../repositories/index.ts';
import { validateBudgetCreate, validateBudgetPatch, validateMonthQuery } from '../validation/budgets.ts';
import { parseIdParam } from '../validation/common.ts';

export function budgetsRouter({ budgets, categories }: Repositories): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(budgets.listWithProgress(validateMonthQuery(req.query)));
  });

  router.post('/', (req, res) => {
    const input = validateBudgetCreate(req.body);
    const category = categories.find(input.categoryId);
    if (!category) {
      throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
    }
    if (category.type !== 'expense') {
      throw validationError([{ field: 'categoryId', message: 'must be an expense category' }]);
    }
    const message = `A budget for "${category.name}" in ${input.month} already exists`;
    if (budgets.findByCategoryAndMonth(input.categoryId, input.month)) throw conflict(message);
    try {
      res.status(201).json(budgets.create(input));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(message);
      throw err;
    }
  });

  router.patch('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Budget');
    if (!budgets.find(id)) throw notFound('Budget');
    const { limitCents } = validateBudgetPatch(req.body);
    res.json(budgets.updateLimit(id, limitCents));
  });

  router.delete('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Budget');
    if (!budgets.find(id)) throw notFound('Budget');
    budgets.delete(id);
    res.status(204).end();
  });

  return router;
}
