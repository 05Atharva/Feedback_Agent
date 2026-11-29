import type { DatabaseSync } from 'node:sqlite';
import { insertedId, type Params } from '../db/sql.js';
import type { Transaction } from '../types.js';
import type { SortKey, TransactionFilters, TransactionInput } from '../validation/transaction.js';

const COLUMNS =
  't.id, t.type, t.amountCents, t.categoryId, t.date, t.description, t.notes, t.createdAt, t.updatedAt';

const ORDER_BY: Record<SortKey, string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amountCents ASC, t.id DESC',
  '-amount': 't.amountCents DESC, t.id DESC',
};

export interface ExportRow {
  id: number;
  date: string;
  type: string;
  category: string;
  description: string;
  amountCents: number;
  notes: string | null;
}

function buildWhere(filters: TransactionFilters): { where: string; params: Params } {
  const clauses: string[] = [];
  const params: Params = [];
  if (filters.type) {
    clauses.push('t.type = ?');
    params.push(filters.type);
  }
  if (filters.categoryId !== undefined) {
    clauses.push('t.categoryId = ?');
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
    clauses.push('t.amountCents >= ?');
    params.push(filters.minAmount);
  }
  if (filters.maxAmount !== undefined) {
    clauses.push('t.amountCents <= ?');
    params.push(filters.maxAmount);
  }
  if (filters.q) {
    clauses.push("(instr(lower(t.description), lower(?)) > 0 OR instr(lower(COALESCE(t.notes, '')), lower(?)) > 0)");
    params.push(filters.q, filters.q);
  }
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export class TransactionRepository {
  constructor(private readonly db: DatabaseSync) {}

  get(id: number): Transaction | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM transactions t WHERE t.id = ?`).get(id) as
      | Transaction
      | undefined;
  }

  list(
    filters: TransactionFilters,
    page: number,
    pageSize: number,
  ): { data: Transaction[]; total: number } {
    const { where, params } = buildWhere(filters);
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS n FROM transactions t ${where}`)
      .get(...params) as unknown as { n: number };
    const data = this.db
      .prepare(
        `SELECT ${COLUMNS} FROM transactions t ${where} ORDER BY ${ORDER_BY[filters.sort]} LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize) as unknown as Transaction[];
    return { data, total: totalRow.n };
  }

  listForExport(filters: TransactionFilters): ExportRow[] {
    const { where, params } = buildWhere(filters);
    return this.db
      .prepare(
        `SELECT t.id, t.date, t.type, c.name AS category, t.description, t.amountCents, t.notes
         FROM transactions t JOIN categories c ON c.id = t.categoryId
         ${where} ORDER BY ${ORDER_BY[filters.sort]}`,
      )
      .all(...params) as unknown as ExportRow[];
  }

  create(input: TransactionInput): Transaction {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `INSERT INTO transactions (type, amountCents, categoryId, date, description, notes, createdAt, updatedAt)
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
    return this.get(insertedId(result)) as Transaction;
  }

  update(id: number, input: TransactionInput): Transaction {
    this.db
      .prepare(
        `UPDATE transactions SET type = ?, amountCents = ?, categoryId = ?, date = ?,
           description = ?, notes = ?, updatedAt = ? WHERE id = ?`,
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
    return this.get(id) as Transaction;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
  }
}
