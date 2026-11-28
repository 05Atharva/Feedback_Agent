import type { SQLInputValue } from 'node:sqlite';
import type { Db } from '../db.js';
import type { Transaction, TxFilters, TxSort } from '../types.js';

const COLUMNS = `t.id, t.type, t.amount_cents AS amountCents, t.category_id AS categoryId, t.date,
  t.description, t.notes, t.created_at AS createdAt, t.updated_at AS updatedAt`;

const ORDER: Record<TxSort, string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amount_cents ASC, t.id DESC',
  '-amount': 't.amount_cents DESC, t.id DESC',
};

function buildWhere(filters: TxFilters): { sql: string; params: SQLInputValue[] } {
  const clauses: string[] = [];
  const params: SQLInputValue[] = [];
  if (filters.type) {
    clauses.push('t.type = ?');
    params.push(filters.type);
  }
  if (filters.categoryId !== undefined) {
    clauses.push('t.category_id = ?');
    params.push(filters.categoryId);
  }
  if (filters.from) {
    clauses.push('t.date >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    clauses.push('t.date <= ?');
    params.push(filters.to);
  }
  if (filters.minAmount !== undefined) {
    clauses.push('t.amount_cents >= ?');
    params.push(filters.minAmount);
  }
  if (filters.maxAmount !== undefined) {
    clauses.push('t.amount_cents <= ?');
    params.push(filters.maxAmount);
  }
  if (filters.q) {
    clauses.push("(instr(lower(t.description), lower(?)) > 0 OR instr(lower(COALESCE(t.notes, '')), lower(?)) > 0)");
    params.push(filters.q, filters.q);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export function listTransactions(
  db: Db,
  filters: TxFilters,
  sort: TxSort,
  page: number,
  pageSize: number,
): { data: Transaction[]; total: number } {
  const where = buildWhere(filters);
  const totalRow = db
    .prepare(`SELECT COUNT(*) AS n FROM transactions t ${where.sql}`)
    .get(...where.params) as unknown as { n: number };
  const data = db
    .prepare(`SELECT ${COLUMNS} FROM transactions t ${where.sql} ORDER BY ${ORDER[sort]} LIMIT ? OFFSET ?`)
    .all(...where.params, pageSize, (page - 1) * pageSize) as unknown as Transaction[];
  return { data, total: totalRow.n };
}

export interface ExportRow extends Transaction {
  categoryName: string;
}

export function listTransactionsForExport(db: Db, filters: TxFilters, sort: TxSort): ExportRow[] {
  const where = buildWhere(filters);
  return db
    .prepare(
      `SELECT ${COLUMNS}, c.name AS categoryName FROM transactions t
       JOIN categories c ON c.id = t.category_id ${where.sql} ORDER BY ${ORDER[sort]}`,
    )
    .all(...where.params) as unknown as ExportRow[];
}

export function getTransaction(db: Db, id: number): Transaction | undefined {
  return db.prepare(`SELECT ${COLUMNS} FROM transactions t WHERE t.id = ?`).get(id) as unknown as
    | Transaction
    | undefined;
}

type TxValues = Pick<Transaction, 'type' | 'amountCents' | 'categoryId' | 'date' | 'description' | 'notes'>;

export function insertTransaction(db: Db, v: TxValues): Transaction {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO transactions (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(v.type, v.amountCents, v.categoryId, v.date, v.description, v.notes, now, now);
  return getTransaction(db, Number(result.lastInsertRowid)) as Transaction;
}

export function updateTransaction(db: Db, id: number, v: TxValues): Transaction {
  db.prepare(
    `UPDATE transactions SET type = ?, amount_cents = ?, category_id = ?, date = ?, description = ?,
       notes = ?, updated_at = ? WHERE id = ?`,
  ).run(v.type, v.amountCents, v.categoryId, v.date, v.description, v.notes, new Date().toISOString(), id);
  return getTransaction(db, id) as Transaction;
}

export function deleteTransaction(db: Db, id: number): void {
  db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
}
