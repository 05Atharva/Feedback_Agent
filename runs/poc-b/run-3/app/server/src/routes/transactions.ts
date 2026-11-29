import { Router } from 'express';
import { formatCents, toCsv } from '../csv.ts';
import { notFound, validationError } from '../errors.ts';
import type { Repositories } from '../repositories/index.ts';
import { parseIdParam } from '../validation/common.ts';
import {
  validateExportQuery,
  validateListQuery,
  validateTransactionCreate,
  validateTransactionPatch,
  type TransactionInput,
} from '../validation/transactions.ts';

export function transactionsRouter({ transactions, categories }: Repositories): Router {
  const router = Router();

  /** The category must exist and match the transaction type. */
  function assertCategory(input: TransactionInput): void {
    const category = categories.find(input.categoryId);
    if (!category) {
      throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
    }
    if (category.type !== input.type) {
      throw validationError([
        {
          field: 'categoryId',
          message: `category is of type "${category.type}" but the transaction type is "${input.type}"`,
        },
      ]);
    }
  }

  router.get('/', (req, res) => {
    const { filters, page, pageSize } = validateListQuery(req.query);
    const { rows, total } = transactions.list(filters, page, pageSize);
    res.json({ data: rows, page, pageSize, total });
  });

  // Registered before '/:id' so "export.csv" is not treated as an id.
  router.get('/export.csv', (req, res) => {
    const filters = validateExportQuery(req.query);
    const rows = transactions.listForExport(filters).map((r) => [
      String(r.id),
      r.date,
      r.type,
      r.category,
      r.description,
      formatCents(r.amountCents),
      r.notes ?? '',
    ]);
    const header = ['id', 'date', 'type', 'category', 'description', 'amount', 'notes'];
    res
      .status(200)
      .type('text/csv; charset=utf-8')
      .set('Content-Disposition', `attachment; filename=transactions.csv`)
      .send(toCsv([header, ...rows]));
  });

  router.post('/', (req, res) => {
    const input = validateTransactionCreate(req.body);
    assertCategory(input);
    res.status(201).json(transactions.create(input));
  });

  router.get('/:id', (req, res) => {
    const transaction = transactions.find(parseIdParam(req.params.id, 'Transaction'));
    if (!transaction) throw notFound('Transaction');
    res.json(transaction);
  });

  router.patch('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Transaction');
    const current = transactions.find(id);
    if (!current) throw notFound('Transaction');
    const input = validateTransactionPatch(req.body, current);
    assertCategory(input);
    res.json(transactions.update(id, input));
  });

  router.delete('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Transaction');
    if (!transactions.find(id)) throw notFound('Transaction');
    transactions.delete(id);
    res.status(204).end();
  });

  return router;
}
