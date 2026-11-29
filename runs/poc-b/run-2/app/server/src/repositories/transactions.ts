import type { Db } from '../db';
import { nowIso } from '../db';
import type { Transaction, TxType } from '../types';
import type { TransactionFilters, TransactionInput } from '../validation/transactions';

interface Row {
  id: number;
  type: TxType;
  amount_cents: number;
  category_id: number;
  date: string;
  description: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

type SqlValue = string | number;

const toTransaction = (r: Row): Transaction => ({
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

const ORDER: Record<TransactionFilters['sort'], string> = {
  date: 't.date ASC, t.id DESC',
  '-date': 't.date DESC, t.id DESC',
  amount: 't.amount_cents ASC, t.id DESC',
  '-amount': 't.amount_cents DESC, t.id DESC',
};

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function buildWhere(f: TransactionFilters): {
  where: string;
  params: SqlValue[];
} {
  const clauses: string[] = [];
  const params: SqlValue[] = [];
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
    clauses.push("(t.description LIKE ? ESCAPE '\\' OR COALESCE(t.notes, '') LIKE ? ESCAPE '\\')");
    const like = `%${escapeLike(f.q)}%`;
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
  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}

export interface ExportRow extends Transaction {
  categoryName: string;
}

export class TransactionRepository {
  constructor(private readonly db: Db) {}

  list(
    f: TransactionFilters,
    page: number,
    pageSize: number,
  ): { rows: Transaction[]; total: number } {
    const { where, params } = buildWhere(f);
    const total = (
      this.db
        .prepare(`SELECT COUNT(*) AS n FROM transactions t ${where}`)
        .get(...params) as unknown as {
        n: number;
      }
    ).n;
    const rows = this.db
      .prepare(`SELECT t.* FROM transactions t ${where} ORDER BY ${ORDER[f.sort]} LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize) as unknown as Row[];
    return { rows: rows.map(toTransaction), total };
  }

  listForExport(f: TransactionFilters): ExportRow[] {
    const { where, params } = buildWhere(f);
    const rows = this.db
      .prepare(
        `SELECT t.*, c.name AS category_name FROM transactions t
         JOIN categories c ON c.id = t.category_id ${where} ORDER BY ${ORDER[f.sort]}`,
      )
      .all(...params) as unknown as (Row & { category_name: string })[];
    return rows.map((r) => ({
      ...toTransaction(r),
      categoryName: r.category_name,
    }));
  }

  get(id: number): Transaction | undefined {
    const row = this.db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as unknown as
      Row | undefined;
    return row ? toTransaction(row) : undefined;
  }

  create(input: TransactionInput): Transaction {
    const ts = nowIso();
    const res = this.db
      .prepare(
        `INSERT INTO transactions
           (type, amount_cents, category_id, date, description, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.type,
        input.amountCents,
        input.categoryId,
        input.date,
        input.description,
        input.notes,
        ts,
        ts,
      );
    return this.get(Number(res.lastInsertRowid)) as Transaction;
  }

  update(id: number, input: TransactionInput): Transaction | undefined {
    this.db
      .prepare(
        `UPDATE transactions SET type = ?, amount_cents = ?, category_id = ?, date = ?,
           description = ?, notes = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        input.type,
        input.amountCents,
        input.categoryId,
        input.date,
        input.description,
        input.notes,
        nowIso(),
        id,
      );
    return this.get(id);
  }

  delete(id: number): boolean {
    return Number(this.db.prepare('DELETE FROM transactions WHERE id = ?').run(id).changes) > 0;
  }
}
