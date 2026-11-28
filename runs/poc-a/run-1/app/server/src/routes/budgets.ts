import { Router } from 'express';
import type { Db } from '../db.js';
import * as service from '../services/budgets.js';
import { validateBudgetPatch, validateNewBudget } from '../validation/budgets.js';
import { parseId, requireMonthQuery } from '../validation/common.js';

export function budgetsRouter(db: Db): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(service.listBudgets(db, requireMonthQuery(req.query)));
  });

  router.post('/', (req, res) => {
    res.status(201).json(service.createBudget(db, validateNewBudget(req.body)));
  });

  router.patch('/:id', (req, res) => {
    const current = service.requireBudget(db, parseId(req.params.id));
    const { limitCents } = validateBudgetPatch(req.body);
    res.json(service.changeBudgetLimit(db, current, limitCents));
  });

  router.delete('/:id', (req, res) => {
    service.removeBudget(db, service.requireBudget(db, parseId(req.params.id)));
    res.status(204).end();
  });

  return router;
}
