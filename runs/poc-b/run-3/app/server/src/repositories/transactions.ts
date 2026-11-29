import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { EntryType, SortKey, Transaction, TransactionFilters } from '../models.ts';

interface TransactionRow {
  id: number;
  type: string;
  amount_cents: number;
  category_id: number;
  date: string;
  description: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const toTransaction = (r: TransactionRow): Transaction => ({
  id: r.id,
  type: r.type as EntryType,
  amountCents: r.amount_cents,
  categoryId: r.category_id,
  date: r.date,
  description: r.description,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const COLUMNS =
  't.id, t.type, t.amount_cents, t.category_id, t.date, t.description, t.notes, t.created_at, t.updated_at';

const ORDER_BY: Record<SortKey, string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amount_cents ASC, t.id DESC',
  '-amount': 't.amount_cents DESC, t.id DESC',
};

export interface TransactionInput {
  type: EntryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

export interface ExportRow {
  id: number;
  date: string;
  type: EntryType;
  category: string;
  description: string;
  amountCents: number;
  notes: string | null;
}

function buildWhere(f: TransactionFilters): { sql: string; params: SQLInputValue[] } {
  const clauses: string[] = [];
  const params: SQLInputValue[] = [];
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
  if (f.minAmount !== undefined) {
    clauses.push('t.amount_cents >= ?');
    params.push(f.minAmount);
  }
  if (f.maxAmount !== undefined) {
    clauses.push('t.amount_cents <= ?');
    params.push(f.maxAmount);
  }
  if (f.q !== undefined && f.q !== '') {
    const needle = f.q.toLowerCase();
    clauses.push('(instr(js_lower(t.description), ?) > 0 OR instr(js_lower(COALESCE(t.notes, \'\')), ?) > 0)');
    params.push(needle, needle);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export class TransactionRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  list(filters: TransactionFilters, page: number, pageSize: number): { rows: Transaction[]; total: number } {
    const where = buildWhere(filters);
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS n FROM transactions t ${where.sql}`)
      .get(...where.params) as unknown as { n: number };
    const rows = this.db
      .prepare(
        `SELECT ${COLUMNS} FROM transactions t ${where.sql} ORDER BY ${ORDER_BY[filters.sort]} LIMIT ? OFFSET ?`,
      )
      .all(...where.params, pageSize, (page - 1) * pageSize) as unknown as TransactionRow[];
    return { rows: rows.map(toTransaction), total: totalRow.n };
  }

  listForExport(filters: TransactionFilters): ExportRow[] {
    const where = buildWhere(filters);
    const rows = this.db
      .prepare(
        `SELECT t.id, t.date, t.type, c.name AS category, t.description, t.amount_cents, t.notes
         FROM transactions t JOIN categories c ON c.id = t.category_id
         ${where.sql} ORDER BY ${ORDER_BY[filters.sort]}`,
      )
      .all(...where.params) as unknown as Array<{
      id: number;
      date: string;
      type: string;
      category: string;
      description: string;
      amount_cents: number;
      notes: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      type: r.type as EntryType,
      category: r.category,
      description: r.description,
      amountCents: r.amount_cents,
      notes: r.notes,
    }));
  }

  find(id: number): Transaction | undefined {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM transactions t WHERE t.id = ?`).get(id) as unknown as
      | TransactionRow
      | undefined;
    return row ? toTransaction(row) : undefined;
  }

  create(input: TransactionInput): Transaction {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO transactions (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(input.type, input.amountCents, input.categoryId, input.date, input.description, input.notes, now, now);
    return this.find(Number(result.lastInsertRowid)) as Transaction;
  }

  update(id: number, input: TransactionInput): Transaction {
    this.db
      .prepare(
        `UPDATE transactions SET type = ?, amount_cents = ?, category_id = ?, date = ?, description = ?, notes = ?,
         updated_at = ? WHERE id = ?`,
      )
      .run(
        input.type,
        input.amountCents,
        input.categoryId,
        input.date,
        input.description,
        input.notes,
        new Date().toISOString(),
        id,
      );
    return this.find(id) as Transaction;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
  }
}
