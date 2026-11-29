import { Db, nowIso, Param } from '../db.js';
import { CategoryType, Transaction, TransactionFilters, TransactionSort } from '../types.js';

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

export interface ExportRow {
  id: number;
  date: string;
  type: CategoryType;
  category: string;
  description: string;
  amountCents: number;
  notes: string | null;
}

export interface TransactionWrite {
  type: CategoryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

const toTransaction = (r: TransactionRow): Transaction => ({
  id: r.id,
  type: r.type,
  amountCents: r.amount_cents,
  categoryId: r.category_id,
  date: r.date,
  description: r.description,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const ORDER_BY: Record<TransactionSort, string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amount_cents ASC, t.id DESC',
  '-amount': 't.amount_cents DESC, t.id DESC',
};

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function buildWhere(f: TransactionFilters): { sql: string; params: Param[] } {
  const clauses: string[] = [];
  const params: Param[] = [];
  if (f.type) {
    clauses.push('t.type = ?');
    params.push(f.type);
  }
  if (f.categoryId !== undefined) {
    clauses.push('t.category_id = ?');
    params.push(f.categoryId);
  }
  if (f.from) {
    clauses.push('t.date >= ?');
    params.push(f.from);
  }
  if (f.to) {
    clauses.push('t.date <= ?');
    params.push(f.to);
  }
  if (f.q) {
    const like = `%${escapeLike(f.q.toLowerCase())}%`;
    clauses.push("(lower(t.description) LIKE ? ESCAPE '\\' OR lower(COALESCE(t.notes, '')) LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  if (f.minAmount !== undefined) {
    clauses.push('t.amount_cents >= ?');
    params.push(f.minAmount);
  }
  if (f.maxAmount !== undefined) {
    clauses.push('t.amount_cents <= ?');
    params.push(f.maxAmount);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

const COLUMNS =
  't.id, t.type, t.amount_cents, t.category_id, t.date, t.description, t.notes, t.created_at, t.updated_at';

export function createTransactionRepository(db: Db) {
  function getById(id: number): Transaction | undefined {
    const row = db
      .prepare(`SELECT ${COLUMNS} FROM transactions t WHERE t.id = ?`)
      .get(id) as unknown as TransactionRow | undefined;
    return row ? toTransaction(row) : undefined;
  }

  function list(
    filters: TransactionFilters,
    page: number,
    pageSize: number,
  ): { data: Transaction[]; total: number } {
    const where = buildWhere(filters);
    const totalRow = db
      .prepare(`SELECT COUNT(*) AS n FROM transactions t ${where.sql}`)
      .get(...where.params) as unknown as { n: number };
    const total = totalRow.n;
    const offset = (page - 1) * pageSize;
    if (offset >= total) return { data: [], total };
    const rows = db
      .prepare(
        `SELECT ${COLUMNS} FROM transactions t ${where.sql} ORDER BY ${ORDER_BY[filters.sort]} LIMIT ? OFFSET ?`,
      )
      .all(...where.params, pageSize, offset) as unknown as TransactionRow[];
    return { data: rows.map(toTransaction), total };
  }

  function listForExport(filters: TransactionFilters): ExportRow[] {
    const where = buildWhere(filters);
    const rows = db
      .prepare(
        `SELECT t.id, t.date, t.type, c.name AS category, t.description, t.amount_cents, t.notes
         FROM transactions t JOIN categories c ON c.id = t.category_id
         ${where.sql} ORDER BY ${ORDER_BY[filters.sort]}`,
      )
      .all(...where.params) as unknown as {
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

  function create(input: TransactionWrite): Transaction {
    const now = nowIso();
    const result = db
      .prepare(
        `INSERT INTO transactions (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.type,
        input.amountCents,
        input.categoryId,
        input.date,
        input.description,
        input.notes,
        now,
        now,
      );
    return getById(Number(result.lastInsertRowid))!;
  }

  function update(id: number, input: TransactionWrite): Transaction {
    db.prepare(
      `UPDATE transactions SET type = ?, amount_cents = ?, category_id = ?, date = ?,
         description = ?, notes = ?, updated_at = ? WHERE id = ?`,
    ).run(
      input.type,
      input.amountCents,
      input.categoryId,
      input.date,
      input.description,
      input.notes,
      nowIso(),
      id,
    );
    return getById(id)!;
  }

  function remove(id: number): void {
    db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
  }

  return { getById, list, listForExport, create, update, remove };
}

export type TransactionRepository = ReturnType<typeof createTransactionRepository>;
