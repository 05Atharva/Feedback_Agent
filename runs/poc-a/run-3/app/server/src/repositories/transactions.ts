import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { CategoryType } from '../validation/common.js';
import type { SortValue, TransactionFilters, TransactionInput } from '../validation/transaction.js';

export interface Transaction {
  id: number;
  type: CategoryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TransactionRow {
  id: number;
  type: CategoryType;
  amount_cents: number;
  category_id: number;
  date: string;
  description: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS =
  't.id, t.type, t.amount_cents, t.category_id, t.date, t.description, t.notes, t.created_at, t.updated_at';

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    type: row.type,
    amountCents: row.amount_cents,
    categoryId: row.category_id,
    date: row.date,
    description: row.description,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const ORDER_BY: Record<SortValue, string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amount_cents ASC, t.id DESC',
  '-amount': 't.amount_cents DESC, t.id DESC',
};

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function buildWhere(filters: TransactionFilters): { sql: string; params: SQLInputValue[] } {
  const clauses: string[] = [];
  const params: SQLInputValue[] = [];
  if (filters.type !== undefined) {
    clauses.push('t.type = ?');
    params.push(filters.type);
  }
  if (filters.categoryId !== undefined) {
    clauses.push('t.category_id = ?');
    params.push(filters.categoryId);
  }
  if (filters.from !== undefined) {
    clauses.push('t.date >= ?');
    params.push(filters.from);
  }
  if (filters.to !== undefined) {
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
  if (filters.q !== undefined) {
    const like = `%${escapeLike(filters.q.toLowerCase())}%`;
    clauses.push("(js_lower(t.description) LIKE ? ESCAPE '\\' OR js_lower(t.notes) LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export function listTransactions(
  db: DatabaseSync,
  filters: TransactionFilters,
  page: number,
  pageSize: number,
): { data: Transaction[]; total: number } {
  const { sql: where, params } = buildWhere(filters);
  const totalRow = db.prepare(`SELECT COUNT(*) AS n FROM transactions t ${where}`).get(...params) as unknown as {
    n: number;
  };
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset) || offset >= totalRow.n) {
    return { data: [], total: totalRow.n };
  }
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM transactions t ${where} ORDER BY ${ORDER_BY[filters.sort]} LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset) as unknown as TransactionRow[];
  return { data: rows.map(toTransaction), total: totalRow.n };
}

export interface ExportRow {
  id: number;
  date: string;
  type: CategoryType;
  category: string;
  description: string;
  amountCents: number;
  notes: string | null;
}

export function listTransactionsForExport(db: DatabaseSync, filters: TransactionFilters): ExportRow[] {
  const { sql: where, params } = buildWhere(filters);
  const rows = db
    .prepare(
      `SELECT t.id, t.date, t.type, c.name AS category, t.description, t.amount_cents, t.notes
       FROM transactions t JOIN categories c ON c.id = t.category_id
       ${where} ORDER BY ${ORDER_BY[filters.sort]}`,
    )
    .all(...params) as unknown as {
    id: number;
    date: string;
    type: CategoryType;
    category: string;
    description: string;
    amount_cents: number;
    notes: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    type: r.type,
    category: r.category,
    description: r.description,
    amountCents: r.amount_cents,
    notes: r.notes,
  }));
}

export function getTransaction(db: DatabaseSync, id: number): Transaction | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM transactions t WHERE t.id = ?`).get(id) as unknown as
    | TransactionRow
    | undefined;
  return row ? toTransaction(row) : undefined;
}

export function insertTransaction(db: DatabaseSync, input: TransactionInput): Transaction {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO transactions (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(input.type, input.amountCents, input.categoryId, input.date, input.description, input.notes, now, now);
  return getTransaction(db, Number(result.lastInsertRowid)) as Transaction;
}

export function updateTransaction(db: DatabaseSync, id: number, input: TransactionInput): Transaction | undefined {
  db.prepare(
    `UPDATE transactions
     SET type = ?, amount_cents = ?, category_id = ?, date = ?, description = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.type,
    input.amountCents,
    input.categoryId,
    input.date,
    input.description,
    input.notes,
    new Date().toISOString(),
    id,
  );
  return getTransaction(db, id);
}

export function deleteTransaction(db: DatabaseSync, id: number): boolean {
  return Number(db.prepare('DELETE FROM transactions WHERE id = ?').run(id).changes) > 0;
}
