import { Router } from 'express';
import type { Db } from '../db.js';
import * as service from '../services/transactions.js';
import { parseId } from '../validation/common.js';
import { parseTransactionQuery } from '../validation/transactions.js';

export function transactionsRouter(db: Db): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(service.listTransactions(db, parseTransactionQuery(req.query, true)));
  });

  // Must be registered before '/:id' so "export.csv" is not treated as an id.
  router.get('/export.csv', (req, res) => {
    const csv = service.exportCsv(db, parseTransactionQuery(req.query, false));
    res.status(200);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="transactions.csv"');
    res.send(csv);
  });

  router.post('/', (req, res) => {
    res.status(201).json(service.createTransaction(db, req.body));
  });

  router.get('/:id', (req, res) => {
    res.json(service.requireTransaction(db, parseId(req.params.id)));
  });

  router.patch('/:id', (req, res) => {
    const current = service.requireTransaction(db, parseId(req.params.id));
    res.json(service.patchTransaction(db, current, req.body));
  });

  router.delete('/:id', (req, res) => {
    service.removeTransaction(db, service.requireTransaction(db, parseId(req.params.id)));
    res.status(204).end();
  });

  return router;
}
