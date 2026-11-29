import { Router } from 'express';
import type { Db } from '../db.js';
import { Issues } from '../errors.js';
import { getSummary, getTrend } from '../services/summary.js';
import { queryInt, requireMonthQuery } from '../validation/common.js';

export function summaryRouter(db: Db): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(getSummary(db, requireMonthQuery(req.query)));
  });

  router.get('/trend', (req, res) => {
    const issues = new Issues();
    let end: string | undefined;
    try {
      end = requireMonthQuery(req.query, 'end');
    } catch {
      issues.add('end', 'is required and must be a month in YYYY-MM format');
    }
    const months = queryInt(req.query, 'months', issues) ?? 6;
    if (!issues.has('months') && (months < 1 || months > 24)) {
      issues.add('months', 'must be an integer between 1 and 24');
    }
    issues.throwIfAny();
    res.json(getTrend(db, end as string, months));
  });

  return router;
}
