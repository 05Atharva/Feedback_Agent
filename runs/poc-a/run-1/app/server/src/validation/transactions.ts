import { Issues } from '../errors.js';
import type { Category, Transaction, TxFilters, TxSort, TxType } from '../types.js';
import {
  type Body,
  isCents,
  isPositiveInt,
  isTxType,
  isValidDate,
  queryInt,
  requireObjectBody,
} from './common.js';

export interface TxInput {
  type: TxType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

const WRITABLE = ['type', 'amountCents', 'categoryId', 'date', 'description', 'notes'] as const;

/**
 * Validates a transaction body. `base` is the existing record for PATCH (the body is merged on
 * top of it and the result validated) or undefined for create.
 */
export function validateTransactionInput(
  body: unknown,
  findCategory: (id: number) => Category | undefined,
  base?: Transaction,
): TxInput {
  const b = requireObjectBody(body);
  const merged: Body = {};
  if (base) for (const key of WRITABLE) merged[key] = base[key];
  for (const key of WRITABLE) if (b[key] !== undefined) merged[key] = b[key];

  const issues = new Issues();

  let type: TxType | undefined;
  if (merged.type === undefined) issues.add('type', 'is required');
  else if (!isTxType(merged.type)) issues.add('type', 'must be "expense" or "income"');
  else type = merged.type;

  let amountCents: number | undefined;
  if (merged.amountCents === undefined) issues.add('amountCents', 'is required');
  else if (!isCents(merged.amountCents)) issues.add('amountCents', 'must be an integer between 1 and 100000000');
  else amountCents = merged.amountCents;

  let categoryId: number | undefined;
  if (merged.categoryId === undefined) issues.add('categoryId', 'is required');
  else if (!isPositiveInt(merged.categoryId)) issues.add('categoryId', 'must be a positive integer');
  else categoryId = merged.categoryId;

  let date: string | undefined;
  if (merged.date === undefined) issues.add('date', 'is required');
  else if (typeof merged.date !== 'string' || !isValidDate(merged.date)) {
    issues.add('date', 'must be a valid calendar date in YYYY-MM-DD format');
  } else date = merged.date;

  let description: string | undefined;
  if (merged.description === undefined) issues.add('description', 'is required');
  else if (typeof merged.description !== 'string') issues.add('description', 'must be a string');
  else {
    const trimmed = merged.description.trim();
    if (trimmed.length < 1 || trimmed.length > 120) issues.add('description', 'must be between 1 and 120 characters');
    else description = trimmed;
  }

  let notes: string | null = null;
  if (merged.notes !== undefined && merged.notes !== null) {
    if (typeof merged.notes !== 'string') issues.add('notes', 'must be a string or null');
    else if (merged.notes.length > 500) issues.add('notes', 'must be at most 500 characters');
    else notes = merged.notes.trim() === '' ? null : merged.notes;
  }

  if (categoryId !== undefined) {
    const category = findCategory(categoryId);
    if (!category) issues.add('categoryId', 'category does not exist');
    else if (type !== undefined && category.type !== type) {
      issues.add('categoryId', `category is an ${category.type} category but the transaction type is ${type}`);
    }
  }

  issues.throwIfAny();
  return {
    type: type as TxType,
    amountCents: amountCents as number,
    categoryId: categoryId as number,
    date: date as string,
    description: description as string,
    notes,
  };
}

const SORTS: readonly TxSort[] = ['date', '-date', 'amount', '-amount'];

export interface TxQuery {
  filters: TxFilters;
  sort: TxSort;
  page: number;
  pageSize: number;
}

/** Parses list/export query parameters. Pagination values are only validated when `paginate`. */
export function parseTransactionQuery(query: Record<string, unknown>, paginate: boolean): TxQuery {
  const issues = new Issues();
  const filters: TxFilters = {};

  if (query.type !== undefined) {
    if (!isTxType(query.type)) issues.add('type', 'must be "expense" or "income"');
    else filters.type = query.type;
  }

  const categoryId = queryInt(query, 'categoryId', issues);
  if (categoryId !== undefined) {
    if (categoryId < 1) issues.add('categoryId', 'must be a positive integer');
    else filters.categoryId = categoryId;
  }

  for (const field of ['from', 'to'] as const) {
    const value = query[field];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !isValidDate(value)) issues.add(field, 'must be a valid date in YYYY-MM-DD format');
    else filters[field] = value;
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    issues.add('from', 'must not be after "to"');
  }

  if (query.q !== undefined) {
    if (typeof query.q !== 'string') issues.add('q', 'must be a string');
    else if (query.q !== '') filters.q = query.q;
  }

  for (const field of ['minAmount', 'maxAmount'] as const) {
    const value = queryInt(query, field, issues);
    if (value !== undefined) filters[field] = value;
  }
  if (filters.minAmount !== undefined && filters.maxAmount !== undefined && filters.minAmount > filters.maxAmount) {
    issues.add('minAmount', 'must not be greater than maxAmount');
  }

  let sort: TxSort = '-date';
  if (query.sort !== undefined) {
    if (typeof query.sort !== 'string' || !SORTS.includes(query.sort as TxSort)) {
      issues.add('sort', 'must be one of date, -date, amount, -amount');
    } else sort = query.sort as TxSort;
  }

  let page = 1;
  let pageSize = 20;
  if (paginate) {
    const p = queryInt(query, 'page', issues);
    if (p !== undefined) {
      if (p < 1) issues.add('page', 'must be an integer of at least 1');
      else page = p;
    }
    const ps = queryInt(query, 'pageSize', issues);
    if (ps !== undefined) {
      if (ps < 1 || ps > 100) issues.add('pageSize', 'must be an integer between 1 and 100');
      else pageSize = ps;
    }
  }

  issues.throwIfAny();
  return { filters, sort, page, pageSize };
}
