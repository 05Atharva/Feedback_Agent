import { Router } from 'express';
import { conflict, notFound } from '../errors';
import type { BudgetRepository } from '../repositories/budgets';
import type { CategoryRepository } from '../repositories/categories';
import { parseCreateBudget, parseMonthQuery, parsePatchBudget } from '../validation/budgets';
import { parseId } from '../validation/common';

export function budgetsRouter(repo: BudgetRepository, categories: CategoryRepository): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(repo.listWithProgress(parseMonthQuery(req.query)));
  });

  router.post('/', (req, res) => {
    const input = parseCreateBudget(req.body, (id) => categories.get(id));
    if (repo.findByCategoryAndMonth(input.categoryId, input.month)) {
      throw conflict(`A budget for this category already exists for ${input.month}`);
    }
    res.status(201).json(repo.create(input));
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !repo.get(id)) throw notFound('Budget');
    const { limitCents } = parsePatchBudget(req.body);
    res.json(repo.updateLimit(id, limitCents));
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !repo.delete(id)) throw notFound('Budget');
    res.status(204).end();
  });

  return router;
}
