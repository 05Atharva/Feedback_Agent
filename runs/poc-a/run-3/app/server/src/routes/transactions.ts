import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { toCsv, formatCents } from '../csv.js';
import { notFound, validationError } from '../errors.js';
import { getCategory } from '../repositories/categories.js';
import {
  deleteTransaction,
  getTransaction,
  insertTransaction,
  listTransactions,
  listTransactionsForExport,
  updateTransaction,
} from '../repositories/transactions.js';
import { parseId } from '../validation/common.js';
import {
  validateTransactionCreate,
  validateTransactionExportQuery,
  validateTransactionListQuery,
  validateTransactionPatch,
  type TransactionInput,
} from '../validation/transaction.js';

/** Checks that the category exists and has the same type as the transaction. */
function assertCategoryMatches(db: DatabaseSync, input: TransactionInput): void {
  const category = getCategory(db, input.categoryId);
  if (!category) {
    throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
  }
  if (category.type !== input.type) {
    throw validationError([
      { field: 'categoryId', message: `category type "${category.type}" does not match transaction type "${input.type}"` },
    ]);
  }
}

export function transactionsRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const { page, pageSize, ...filters } = validateTransactionListQuery(req.query);
    const { data, total } = listTransactions(db, filters, page, pageSize);
    res.json({ data, page, pageSize, total });
  });

  // Must be registered before "/:id".
  router.get('/export.csv', (req, res) => {
    const filters = validateTransactionExportQuery(req.query);
    const rows = listTransactionsForExport(db, filters).map((r) => [
      String(r.id),
      r.date,
      r.type,
      r.category,
      r.description,
      formatCents(r.amountCents),
      r.notes ?? '',
    ]);
    const csv = toCsv(['id', 'date', 'type', 'category', 'description', 'amount', 'notes'], rows);
    res
      .status(200)
      .set('Content-Type', 'text/csv; charset=utf-8')
      .set('Content-Disposition', 'attachment; filename="transactions.csv"')
      .send(csv);
  });

  router.post('/', (req, res) => {
    const input = validateTransactionCreate(req.body);
    assertCategoryMatches(db, input);
    res.status(201).json(insertTransaction(db, input));
  });

  router.get('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const transaction = id === null ? undefined : getTransaction(db, id);
    if (!transaction) throw notFound('Transaction');
    res.json(transaction);
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const current = id === null ? undefined : getTransaction(db, id);
    if (id === null || !current) throw notFound('Transaction');
    const patch = validateTransactionPatch(req.body);
    const merged: TransactionInput = {
      type: patch.type ?? current.type,
      amountCents: patch.amountCents ?? current.amountCents,
      categoryId: patch.categoryId ?? current.categoryId,
      date: patch.date ?? current.date,
      description: patch.description ?? current.description,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
    };
    assertCategoryMatches(db, merged);
    res.json(updateTransaction(db, id, merged));
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !deleteTransaction(db, id)) throw notFound('Transaction');
    res.status(204).end();
  });

  return router;
}
