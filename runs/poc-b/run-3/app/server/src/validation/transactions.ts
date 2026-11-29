import type { EntryType, SortKey, Transaction, TransactionFilters } from '../models.ts';
import {
  Issues,
  ENTRY_TYPES,
  centsCheck,
  dateCheck,
  entryType,
  field,
  idCheck,
  queryDate,
  queryEnum,
  queryInt,
  queryString,
  readBody,
  trimmedString,
  type Check,
} from './common.ts';

export interface TransactionInput {
  type: EntryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

const descriptionCheck = trimmedString(1, 120);
const notesCheck: Check<string | null> = (v) => {
  if (v === null) return { value: null };
  if (typeof v !== 'string') return { error: 'must be a string or null' };
  return v.length > 500 ? { error: 'must be at most 500 characters' } : { value: v };
};

export function validateTransactionCreate(rawBody: unknown): TransactionInput {
  const body = readBody(rawBody);
  const issues = new Issues();
  const type = field(body, 'type', entryType, issues, true);
  const amountCents = field(body, 'amountCents', centsCheck, issues, true);
  const categoryId = field(body, 'categoryId', idCheck, issues, true);
  const date = field(body, 'date', dateCheck, issues, true);
  const description = field(body, 'description', descriptionCheck, issues, true);
  const notes = field(body, 'notes', notesCheck, issues, false);
  issues.throwIfAny();
  return {
    type: type as EntryType,
    amountCents: amountCents as number,
    categoryId: categoryId as number,
    date: date as string,
    description: description as string,
    notes: notes ?? null,
  };
}

/** Validates the supplied fields and returns the resulting (merged) record. */
export function validateTransactionPatch(rawBody: unknown, current: Transaction): TransactionInput {
  const body = readBody(rawBody);
  const issues = new Issues();
  const type = field(body, 'type', entryType, issues, false);
  const amountCents = field(body, 'amountCents', centsCheck, issues, false);
  const categoryId = field(body, 'categoryId', idCheck, issues, false);
  const date = field(body, 'date', dateCheck, issues, false);
  const description = field(body, 'description', descriptionCheck, issues, false);
  const notes = field(body, 'notes', notesCheck, issues, false);
  issues.throwIfAny();
  return {
    type: type ?? current.type,
    amountCents: amountCents ?? current.amountCents,
    categoryId: categoryId ?? current.categoryId,
    date: date ?? current.date,
    description: description ?? current.description,
    notes: notes !== undefined ? notes : current.notes,
  };
}

const SORTS: readonly SortKey[] = ['date', '-date', 'amount', '-amount'];
const QUERY_MSG = 'Invalid query parameters';

function parseFilters(query: Record<string, unknown>, issues: Issues): TransactionFilters {
  const filters: TransactionFilters = { sort: '-date' };
  const type = queryEnum(query, 'type', issues, ENTRY_TYPES);
  const categoryId = queryInt(query, 'categoryId', issues, 1, Number.MAX_SAFE_INTEGER);
  const from = queryDate(query, 'from', issues);
  const to = queryDate(query, 'to', issues);
  const q = queryString(query, 'q', issues);
  const minAmount = queryInt(query, 'minAmount', issues, 0, Number.MAX_SAFE_INTEGER);
  const maxAmount = queryInt(query, 'maxAmount', issues, 0, Number.MAX_SAFE_INTEGER);
  const sort = queryEnum(query, 'sort', issues, SORTS);
  if (from && to && from > to) issues.add('from', 'must not be after "to"');
  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) {
    issues.add('minAmount', 'must not be greater than maxAmount');
  }
  if (type) filters.type = type;
  if (categoryId !== undefined) filters.categoryId = categoryId;
  if (from) filters.from = from;
  if (to) filters.to = to;
  if (q !== undefined) filters.q = q;
  if (minAmount !== undefined) filters.minAmount = minAmount;
  if (maxAmount !== undefined) filters.maxAmount = maxAmount;
  if (sort) filters.sort = sort;
  return filters;
}

export function validateExportQuery(query: Record<string, unknown>): TransactionFilters {
  const issues = new Issues();
  const filters = parseFilters(query, issues);
  issues.throwIfAny(QUERY_MSG);
  return filters;
}

export function validateListQuery(query: Record<string, unknown>): {
  filters: TransactionFilters;
  page: number;
  pageSize: number;
} {
  const issues = new Issues();
  const filters = parseFilters(query, issues);
  const page = queryInt(query, 'page', issues, 1, Number.MAX_SAFE_INTEGER / 100);
  const pageSize = queryInt(query, 'pageSize', issues, 1, 100);
  issues.throwIfAny(QUERY_MSG);
  return { filters, page: page ?? 1, pageSize: pageSize ?? 20 };
}
