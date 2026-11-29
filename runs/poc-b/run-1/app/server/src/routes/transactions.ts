import { Router } from 'express';
import { ErrorDetail, notFound, validationError } from '../errors.js';
import { CategoryRepository } from '../repositories/categories.js';
import { TransactionRepository } from '../repositories/transactions.js';
import { CSV_HEADER, csvField, formatCents } from '../util/csv.js';
import {
  parseId,
  parseTransactionCreate,
  parseTransactionPatch,
  parseTransactionQuery,
  TransactionFields,
} from '../validation.js';

export function transactionRoutes(
  transactions: TransactionRepository,
  categories: CategoryRepository,
): Router {
  const router = Router();

  /** Checks the category exists and matches the transaction type. */
  function assertCategoryMatches(record: TransactionFields): void {
    const category = categories.getById(record.categoryId);
    const details: ErrorDetail[] = [];
    if (!category) {
      details.push({ field: 'categoryId', message: 'category does not exist' });
    } else if (category.type !== record.type) {
      details.push({
        field: 'categoryId',
        message: `category type "${category.type}" does not match transaction type "${record.type}"`,
      });
    }
    if (details.length > 0) throw validationError(details);
  }

  const loadOr404 = (rawId: string) => {
    const id = parseId(rawId);
    const tx = id === null ? undefined : transactions.getById(id);
    if (!tx) throw notFound('Transaction not found');
    return tx;
  };

  router.get('/', (req, res) => {
    const { filters, page, pageSize } = parseTransactionQuery(req.query);
    const { data, total } = transactions.list(filters, page, pageSize);
    res.json({ data, page, pageSize, total });
  });

  // Must be registered before "/:id".
  router.get('/export.csv', (req, res) => {
    const { filters } = parseTransactionQuery(req.query);
    const lines = [CSV_HEADER];
    for (const r of transactions.listForExport(filters)) {
      lines.push(
        [
          csvField(r.id),
          csvField(r.date),
          csvField(r.type),
          csvField(r.category),
          csvField(r.description),
          csvField(formatCents(r.amountCents)),
          csvField(r.notes),
        ].join(','),
      );
    }
    res
      .status(200)
      .type('text/csv; charset=utf-8')
      .set('Content-Disposition', 'attachment; filename="transactions.csv"')
      .send(`${lines.join('\n')}\n`);
  });

  router.post('/', (req, res) => {
    const input = parseTransactionCreate(req.body);
    assertCategoryMatches(input);
    res.status(201).json(transactions.create(input));
  });

  router.get('/:id', (req, res) => {
    res.json(loadOr404(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    const patch = parseTransactionPatch(req.body);
    const merged: TransactionFields = {
      type: patch.type ?? current.type,
      amountCents: patch.amountCents ?? current.amountCents,
      categoryId: patch.categoryId ?? current.categoryId,
      date: patch.date ?? current.date,
      description: patch.description ?? current.description,
      notes: patch.notes !== undefined ? patch.notes : current.notes,
    };
    assertCategoryMatches(merged);
    res.json(transactions.update(current.id, merged));
  });

  router.delete('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    transactions.remove(current.id);
    res.status(204).end();
  });

  return router;
}
