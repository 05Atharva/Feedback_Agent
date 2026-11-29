import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { notFound } from '../errors.js';
import { CategoryRepository } from '../repositories/categories.js';
import { TransactionRepository } from '../repositories/transactions.js';
import { buildCsv } from '../csv.js';
import { parseId, type Input } from '../validation/primitives.js';
import {
  validateTransactionCreate,
  validateTransactionExport,
  validateTransactionList,
  validateTransactionPatch,
} from '../validation/transaction.js';

export function transactionsRouter(db: DatabaseSync): Router {
  const repo = new TransactionRepository(db);
  const categories = new CategoryRepository(db);
  const findCategory = (id: number) => categories.get(id);
  const router = Router();

  function load(rawId: string | undefined) {
    const id = parseId(rawId);
    const transaction = id === null ? undefined : repo.get(id);
    if (!transaction) throw notFound('Transaction');
    return transaction;
  }

  router.get('/', (req, res) => {
    const query = validateTransactionList(req.query as Input);
    const { data, total } = repo.list(query, query.page, query.pageSize);
    res.json({ data, page: query.page, pageSize: query.pageSize, total });
  });

  // Must be registered before "/:id" so "export.csv" is not treated as an id.
  router.get('/export.csv', (req, res) => {
    const filters = validateTransactionExport(req.query as Input);
    const csv = buildCsv(repo.listForExport(filters));
    res
      .status(200)
      .set('Content-Type', 'text/csv; charset=utf-8')
      .set('Content-Disposition', 'attachment; filename="transactions.csv"')
      .send(csv);
  });

  router.post('/', (req, res) => {
    const input = validateTransactionCreate(req.body, findCategory);
    res.status(201).json(repo.create(input));
  });

  router.get('/:id', (req, res) => {
    res.json(load(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    const current = load(req.params.id);
    const input = validateTransactionPatch(req.body, current, findCategory);
    res.json(repo.update(current.id, input));
  });

  router.delete('/:id', (req, res) => {
    const transaction = load(req.params.id);
    repo.delete(transaction.id);
    res.status(204).end();
  });

  return router;
}
