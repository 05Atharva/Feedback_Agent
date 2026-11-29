import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { notFound } from '../errors.js';
import { BudgetRepository } from '../repositories/budgets.js';
import { CategoryRepository } from '../repositories/categories.js';
import { parseId, type Input } from '../validation/primitives.js';
import {
  validateBudgetCreate,
  validateBudgetPatch,
  validateMonthQuery,
} from '../validation/budget.js';

export function budgetsRouter(db: DatabaseSync): Router {
  const repo = new BudgetRepository(db);
  const categories = new CategoryRepository(db);
  const router = Router();

  function load(rawId: string | undefined) {
    const id = parseId(rawId);
    const budget = id === null ? undefined : repo.get(id);
    if (!budget) throw notFound('Budget');
    return budget;
  }

  router.get('/', (req, res) => {
    const month = validateMonthQuery(req.query as Input);
    res.json(repo.listWithProgress(month));
  });

  router.post('/', (req, res) => {
    const input = validateBudgetCreate(req.body, (id) => categories.get(id));
    res.status(201).json(repo.create(input));
  });

  router.patch('/:id', (req, res) => {
    const current = load(req.params.id);
    const { limitCents } = validateBudgetPatch(req.body);
    res.json(repo.updateLimit(current.id, limitCents));
  });

  router.delete('/:id', (req, res) => {
    const budget = load(req.params.id);
    repo.delete(budget.id);
    res.status(204).end();
  });

  return router;
}
