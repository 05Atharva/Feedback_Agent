import {
  Issues,
  TRANSACTION_TYPES,
  checkCents,
  checkDate,
  checkEnum,
  checkPositiveInt,
  checkTrimmedString,
  has,
  requireObjectBody,
  type CategoryType,
} from './common.js';
import { queryCategoryType, queryDate, queryEnum, queryInt, queryString } from './query.js';

export interface TransactionInput {
  type: CategoryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

export type TransactionPatch = Partial<TransactionInput>;

function checkNotes(value: unknown, issues: Issues): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') {
    issues.add('notes', 'must be a string or null');
    return undefined;
  }
  if (value.length > 500) {
    issues.add('notes', 'must be at most 500 characters');
    return undefined;
  }
  return value;
}

export function validateTransactionCreate(body: unknown): TransactionInput {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const required = <T>(key: string, check: (v: unknown) => T | undefined): T | undefined => {
    if (!has(obj, key) || obj[key] === null) {
      issues.add(key, 'is required');
      return undefined;
    }
    return check(obj[key]);
  };
  const type = required('type', (v) => checkEnum(v, 'type', TRANSACTION_TYPES, issues));
  const amountCents = required('amountCents', (v) => checkCents(v, 'amountCents', issues));
  const categoryId = required('categoryId', (v) => checkPositiveInt(v, 'categoryId', issues));
  const date = required('date', (v) => checkDate(v, 'date', issues));
  const description = required('description', (v) => checkTrimmedString(v, 'description', 1, 120, issues));
  const notes = has(obj, 'notes') ? checkNotes(obj.notes, issues) : null;
  issues.throwIfAny();
  return {
    type: type as CategoryType,
    amountCents: amountCents as number,
    categoryId: categoryId as number,
    date: date as string,
    description: description as string,
    notes: notes as string | null,
  };
}

/** Validates only the provided fields; the caller merges and re-checks the resulting record. */
export function validateTransactionPatch(body: unknown): TransactionPatch {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const patch: TransactionPatch = {};
  const optional = (key: string, apply: (v: unknown) => void): void => {
    if (!has(obj, key)) return;
    if (obj[key] === null && key !== 'notes') {
      issues.add(key, 'must not be null');
      return;
    }
    apply(obj[key]);
  };
  optional('type', (v) => {
    const r = checkEnum(v, 'type', TRANSACTION_TYPES, issues);
    if (r !== undefined) patch.type = r;
  });
  optional('amountCents', (v) => {
    const r = checkCents(v, 'amountCents', issues);
    if (r !== undefined) patch.amountCents = r;
  });
  optional('categoryId', (v) => {
    const r = checkPositiveInt(v, 'categoryId', issues);
    if (r !== undefined) patch.categoryId = r;
  });
  optional('date', (v) => {
    const r = checkDate(v, 'date', issues);
    if (r !== undefined) patch.date = r;
  });
  optional('description', (v) => {
    const r = checkTrimmedString(v, 'description', 1, 120, issues);
    if (r !== undefined) patch.description = r;
  });
  optional('notes', (v) => {
    const r = checkNotes(v, issues);
    if (r !== undefined) patch.notes = r;
  });
  issues.throwIfAny();
  return patch;
}

export const SORT_VALUES = ['date', '-date', 'amount', '-amount'] as const;
export type SortValue = (typeof SORT_VALUES)[number];

export interface TransactionFilters {
  type?: CategoryType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
  sort: SortValue;
}

export interface TransactionListQuery extends TransactionFilters {
  page: number;
  pageSize: number;
}

const MAX_INT = Number.MAX_SAFE_INTEGER;

/** Validates the filter/sort part shared by the list and CSV export endpoints. */
function validateTransactionFilters(query: Record<string, unknown>, issues: Issues): TransactionFilters {
  const type = queryCategoryType(query.type, issues);
  const categoryId = queryInt(query.categoryId, 'categoryId', issues, { min: 1, max: MAX_INT });
  const from = queryDate(query.from, 'from', issues);
  const to = queryDate(query.to, 'to', issues);
  const q = queryString(query.q, 'q', issues);
  const minAmount = queryInt(query.minAmount, 'minAmount', issues, { min: 0, max: MAX_INT });
  const maxAmount = queryInt(query.maxAmount, 'maxAmount', issues, { min: 0, max: MAX_INT });
  const sort = queryEnum(query.sort, 'sort', SORT_VALUES, issues) ?? '-date';
  if (from !== undefined && to !== undefined && from > to) {
    issues.add('from', 'must not be after "to"');
  }
  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) {
    issues.add('minAmount', 'must not be greater than "maxAmount"');
  }
  const filters: TransactionFilters = { sort };
  if (type !== undefined) filters.type = type;
  if (categoryId !== undefined) filters.categoryId = categoryId;
  if (from !== undefined) filters.from = from;
  if (to !== undefined) filters.to = to;
  if (q !== undefined) filters.q = q;
  if (minAmount !== undefined) filters.minAmount = minAmount;
  if (maxAmount !== undefined) filters.maxAmount = maxAmount;
  return filters;
}

export function validateTransactionListQuery(query: Record<string, unknown>): TransactionListQuery {
  const issues = new Issues();
  const filters = validateTransactionFilters(query, issues);
  const page = queryInt(query.page, 'page', issues, { min: 1, max: MAX_INT }) ?? 1;
  const pageSize = queryInt(query.pageSize, 'pageSize', issues, { min: 1, max: 100 }) ?? 20;
  issues.throwIfAny('Invalid query parameters');
  return { ...filters, page, pageSize };
}

export function validateTransactionExportQuery(query: Record<string, unknown>): TransactionFilters {
  const issues = new Issues();
  const filters = validateTransactionFilters(query, issues);
  issues.throwIfAny('Invalid query parameters');
  return filters;
}
