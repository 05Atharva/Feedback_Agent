import { Router } from 'express';
import { conflict, notFound, validationError } from '../errors.js';
import { BudgetRepository } from '../repositories/budgets.js';
import { CategoryRepository } from '../repositories/categories.js';
import {
  parseBudgetCreate,
  parseBudgetPatch,
  parseId,
  parseMonthQuery,
} from '../validation.js';

export function budgetRoutes(budgets: BudgetRepository, categories: CategoryRepository): Router {
  const router = Router();

  const loadOr404 = (rawId: string) => {
    const id = parseId(rawId);
    const budget = id === null ? undefined : budgets.getById(id);
    if (!budget) throw notFound('Budget not found');
    return budget;
  };

  router.get('/', (req, res) => {
    res.json(budgets.listWithProgress(parseMonthQuery(req.query)));
  });

  router.post('/', (req, res) => {
    const input = parseBudgetCreate(req.body);
    const category = categories.getById(input.categoryId);
    if (!category) {
      throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
    }
    if (category.type !== 'expense') {
      throw validationError([
        { field: 'categoryId', message: 'budgets can only be set for expense categories' },
      ]);
    }
    if (budgets.findByCategoryAndMonth(input.categoryId, input.month)) {
      throw conflict(`A budget for "${category.name}" in ${input.month} already exists`);
    }
    res.status(201).json(budgets.create(input));
  });

  router.patch('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    const { limitCents } = parseBudgetPatch(req.body);
    res.json(budgets.updateLimit(current.id, limitCents));
  });

  router.delete('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    budgets.remove(current.id);
    res.status(204).end();
  });

  return router;
}
