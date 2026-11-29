import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getSummary, getTrend } from '../repositories/summary.js';
import { validateMonthQuery, validateTrendQuery } from '../validation/summary.js';

export function summaryRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(getSummary(db, validateMonthQuery(req.query)));
  });

  router.get('/trend', (req, res) => {
    const { end, months } = validateTrendQuery(req.query);
    res.json(getTrend(db, end, months));
  });

  return router;
}
