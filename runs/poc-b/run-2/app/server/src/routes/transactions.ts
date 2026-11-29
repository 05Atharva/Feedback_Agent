import { Router } from 'express';
import { notFound } from '../errors';
import type { CategoryRepository } from '../repositories/categories';
import type { TransactionRepository } from '../repositories/transactions';
import { parseId } from '../validation/common';
import {
  parseTransactionQuery,
  pickWritable,
  validateTransactionRecord,
} from '../validation/transactions';

/** RFC 4180 field quoting. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function formatAmount(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export function transactionsRouter(
  repo: TransactionRepository,
  categories: CategoryRepository,
): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const q = parseTransactionQuery(req.query, true);
    const { rows, total } = repo.list(q, q.page, q.pageSize);
    res.json({ data: rows, page: q.page, pageSize: q.pageSize, total });
  });

  // Must be registered before '/:id' so it is not treated as an id.
  router.get('/export.csv', (req, res) => {
    const q = parseTransactionQuery(req.query, false);
    const lines = ['id,date,type,category,description,amount,notes'];
    for (const t of repo.listForExport(q)) {
      lines.push(
        [
          String(t.id),
          t.date,
          t.type,
          csvField(t.categoryName),
          csvField(t.description),
          formatAmount(t.amountCents),
          csvField(t.notes ?? ''),
        ].join(','),
      );
    }
    res
      .status(200)
      .set('Content-Type', 'text/csv; charset=utf-8')
      .set('Content-Disposition', 'attachment; filename="transactions.csv"')
      .send(`${lines.join('\n')}\n`);
  });

  router.post('/', (req, res) => {
    const input = validateTransactionRecord(pickWritable(req.body), (id) => categories.get(id));
    res.status(201).json(repo.create(input));
  });

  router.get('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const tx = id === null ? undefined : repo.get(id);
    if (!tx) throw notFound('Transaction');
    res.json(tx);
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const current = id === null ? undefined : repo.get(id);
    if (id === null || !current) throw notFound('Transaction');
    const patch = pickWritable(req.body);
    const merged = validateTransactionRecord(
      {
        type: current.type,
        amountCents: current.amountCents,
        categoryId: current.categoryId,
        date: current.date,
        description: current.description,
        notes: current.notes,
        ...patch,
      },
      (cid) => categories.get(cid),
    );
    res.json(repo.update(id, merged));
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !repo.delete(id)) throw notFound('Transaction');
    res.status(204).end();
  });

  return router;
}
