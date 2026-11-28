import type { Db } from '../db.js';
import { notFound } from '../errors.js';
import { getCategory } from '../repositories/categories.js';
import * as repo from '../repositories/transactions.js';
import type { Transaction } from '../types.js';
import type { TxInput, TxQuery } from '../validation/transactions.js';
import { validateTransactionInput } from '../validation/transactions.js';
import { transactionsToCsv } from './csv.js';

export function listTransactions(db: Db, q: TxQuery): { data: Transaction[]; page: number; pageSize: number; total: number } {
  const { data, total } = repo.listTransactions(db, q.filters, q.sort, q.page, q.pageSize);
  return { data, page: q.page, pageSize: q.pageSize, total };
}

export function exportCsv(db: Db, q: TxQuery): string {
  return transactionsToCsv(repo.listTransactionsForExport(db, q.filters, q.sort));
}

export function requireTransaction(db: Db, id: number | null): Transaction {
  const tx = id === null ? undefined : repo.getTransaction(db, id);
  if (!tx) throw notFound('Transaction');
  return tx;
}

function validate(db: Db, body: unknown, base?: Transaction): TxInput {
  return validateTransactionInput(body, (id) => getCategory(db, id), base);
}

export function createTransaction(db: Db, body: unknown): Transaction {
  return repo.insertTransaction(db, validate(db, body));
}

export function patchTransaction(db: Db, current: Transaction, body: unknown): Transaction {
  return repo.updateTransaction(db, current.id, validate(db, body, current));
}

export function removeTransaction(db: Db, tx: Transaction): void {
  repo.deleteTransaction(db, tx.id);
}
