import type { FieldIssue } from '../errors';
import type { TxType } from '../types';
import {
  isCents,
  isObject,
  isTxType,
  isValidDate,
  parseQueryInt,
  requireBody,
  throwIfIssues,
} from './common';

export interface TransactionInput {
  type: TxType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

/** Validates a complete (merged) transaction record and returns normalised values. */
export function validateTransactionRecord(
  rec: Record<string, unknown>,
  getCategory: (id: number) => { type: string } | undefined,
): TransactionInput {
  const issues: FieldIssue[] = [];
  if (!isTxType(rec.type)) issues.push({ field: 'type', message: "must be 'expense' or 'income'" });
  if (!isCents(rec.amountCents)) {
    issues.push({
      field: 'amountCents',
      message: 'must be an integer between 1 and 100000000',
    });
  }
  if (
    typeof rec.categoryId !== 'number' ||
    !Number.isSafeInteger(rec.categoryId) ||
    rec.categoryId < 1
  ) {
    issues.push({ field: 'categoryId', message: 'must be a positive integer' });
  } else {
    const category = getCategory(rec.categoryId);
    if (!category) {
      issues.push({ field: 'categoryId', message: 'category does not exist' });
    } else if (isTxType(rec.type) && category.type !== rec.type) {
      issues.push({
        field: 'categoryId',
        message: `category type "${category.type}" does not match "${rec.type}"`,
      });
    }
  }
  if (typeof rec.date !== 'string' || !isValidDate(rec.date)) {
    issues.push({
      field: 'date',
      message: 'must be a valid date in YYYY-MM-DD format',
    });
  }
  let description = '';
  if (typeof rec.description !== 'string') {
    issues.push({ field: 'description', message: 'must be a string' });
  } else {
    description = rec.description.trim();
    if (description.length < 1 || description.length > 120) {
      issues.push({
        field: 'description',
        message: 'must be 1-120 characters',
      });
    }
  }
  let notes: string | null = null;
  if (rec.notes !== undefined && rec.notes !== null) {
    if (typeof rec.notes !== 'string' || rec.notes.length > 500) {
      issues.push({
        field: 'notes',
        message: 'must be a string of at most 500 characters',
      });
    } else {
      notes = rec.notes;
    }
  }
  throwIfIssues(issues);
  return {
    type: rec.type as TxType,
    amountCents: rec.amountCents as number,
    categoryId: rec.categoryId as number,
    date: rec.date as string,
    description,
    notes,
  };
}

const WRITABLE = ['type', 'amountCents', 'categoryId', 'date', 'description', 'notes'] as const;

/** Extracts the writable fields present in the body (unknown fields are ignored). */
export function pickWritable(body: unknown): Record<string, unknown> {
  const b = requireBody(body);
  const out: Record<string, unknown> = {};
  for (const k of WRITABLE) if (b[k] !== undefined) out[k] = b[k];
  return out;
}

export type SortKey = 'date' | '-date' | 'amount' | '-amount';

export interface TransactionFilters {
  type?: TxType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
  sort: SortKey;
}

export interface ListQuery extends TransactionFilters {
  page: number;
  pageSize: number;
}

const SORTS: readonly string[] = ['date', '-date', 'amount', '-amount'];

/** Parses list/export query parameters. Page parameters are validated only when `paginate`. */
export function parseTransactionQuery(query: unknown, paginate: boolean): ListQuery {
  const q = isObject(query) ? query : {};
  const issues: FieldIssue[] = [];
  const out: ListQuery = { sort: '-date', page: 1, pageSize: 20 };

  if (q.type !== undefined) {
    if (isTxType(q.type)) out.type = q.type;
    else issues.push({ field: 'type', message: "must be 'expense' or 'income'" });
  }
  if (q.categoryId !== undefined) {
    const n = parseQueryInt(q.categoryId);
    if (n === null || n < 1) {
      issues.push({
        field: 'categoryId',
        message: 'must be a positive integer',
      });
    } else out.categoryId = n;
  }
  for (const key of ['from', 'to'] as const) {
    const v = q[key];
    if (v === undefined) continue;
    if (typeof v === 'string' && isValidDate(v)) out[key] = v;
    else
      issues.push({
        field: key,
        message: 'must be a valid date in YYYY-MM-DD format',
      });
  }
  if (out.from && out.to && out.from > out.to) {
    issues.push({ field: 'from', message: 'must not be after "to"' });
  }
  if (q.q !== undefined) {
    if (typeof q.q === 'string') {
      if (q.q.length > 0) out.q = q.q;
    } else issues.push({ field: 'q', message: 'must be a string' });
  }
  for (const key of ['minAmount', 'maxAmount'] as const) {
    const v = q[key];
    if (v === undefined) continue;
    const n = parseQueryInt(v);
    if (n === null) issues.push({ field: key, message: 'must be a non-negative integer' });
    else out[key] = n;
  }
  if (out.minAmount !== undefined && out.maxAmount !== undefined && out.minAmount > out.maxAmount) {
    issues.push({
      field: 'minAmount',
      message: 'must not be greater than maxAmount',
    });
  }
  if (q.sort !== undefined) {
    if (typeof q.sort === 'string' && SORTS.includes(q.sort)) out.sort = q.sort as SortKey;
    else
      issues.push({
        field: 'sort',
        message: `must be one of ${SORTS.join(', ')}`,
      });
  }
  if (paginate) {
    if (q.page !== undefined) {
      const n = parseQueryInt(q.page);
      if (n === null || n < 1) issues.push({ field: 'page', message: 'must be an integer >= 1' });
      else out.page = n;
    }
    if (q.pageSize !== undefined) {
      const n = parseQueryInt(q.pageSize);
      if (n === null || n < 1 || n > 100) {
        issues.push({
          field: 'pageSize',
          message: 'must be an integer between 1 and 100',
        });
      } else out.pageSize = n;
    }
  }
  throwIfIssues(issues);
  return out;
}
