import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { conflict, notFound, validationError } from '../errors.js';
import {
  budgetExists,
  deleteBudget,
  getBudget,
  insertBudget,
  listBudgetsWithProgress,
  updateBudgetLimit,
} from '../repositories/budgets.js';
import { getCategory } from '../repositories/categories.js';
import { parseId } from '../validation/common.js';
import { validateBudgetCreate, validateBudgetPatch } from '../validation/budget.js';
import { validateMonthQuery } from '../validation/summary.js';
import { isUniqueViolation } from '../middleware/error.js';

export function budgetsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const month = validateMonthQuery(req.query);
    res.json(listBudgetsWithProgress(db, month));
  });

  router.post('/', (req, res) => {
    const input = validateBudgetCreate(req.body);
    const category = getCategory(db, input.categoryId);
    if (!category) {
      throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
    }
    if (category.type !== 'expense') {
      throw validationError([{ field: 'categoryId', message: 'must be an expense category' }]);
    }
    const duplicate = () => conflict(`A budget for this category already exists for ${input.month}`);
    if (budgetExists(db, input.categoryId, input.month)) throw duplicate();
    try {
      res.status(201).json(insertBudget(db, input));
    } catch (err) {
      if (isUniqueViolation(err)) throw duplicate();
      throw err;
    }
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !getBudget(db, id)) throw notFound('Budget');
    const { limitCents } = validateBudgetPatch(req.body);
    res.json(updateBudgetLimit(db, id, limitCents));
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !deleteBudget(db, id)) throw notFound('Budget');
    res.status(204).end();
  });

  return router;
}
