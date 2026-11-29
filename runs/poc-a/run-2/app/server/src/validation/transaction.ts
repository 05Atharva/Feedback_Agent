import type { Category, EntryType, Transaction } from '../types.js';
import {
  asBody,
  entryType,
  has,
  isCalendarDate,
  isInt,
  Issues,
  queryDate,
  queryInt,
  queryString,
  requiredCents,
  requiredText,
  type Input,
} from './primitives.js';

export interface TransactionInput {
  type: EntryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

const WRITABLE = ['type', 'amountCents', 'categoryId', 'date', 'description', 'notes'] as const;

type CategoryLookup = (id: number) => Category | undefined;

/** Validates a full candidate record (create body, or current record merged with a patch). */
function validateRecord(candidate: Input, findCategory: CategoryLookup): TransactionInput {
  const issues = new Issues();
  const type = entryType(issues, 'type', candidate.type);
  const amountCents = requiredCents(issues, 'amountCents', candidate.amountCents);

  let categoryId: number | undefined;
  if (!isInt(candidate.categoryId) || candidate.categoryId < 1) {
    issues.add('categoryId', 'must be a positive integer');
  } else {
    categoryId = candidate.categoryId;
    const category = findCategory(categoryId);
    if (!category) {
      issues.add('categoryId', 'category does not exist');
    } else if (type && category.type !== type) {
      issues.add('categoryId', `category is of type "${category.type}", expected "${type}"`);
    }
  }

  let date: string | undefined;
  if (typeof candidate.date !== 'string' || !isCalendarDate(candidate.date)) {
    issues.add('date', 'must be a valid date in YYYY-MM-DD format');
  } else {
    date = candidate.date;
  }

  const description = requiredText(issues, 'description', candidate.description, 120);

  let notes: string | null = null;
  const rawNotes = candidate.notes;
  if (rawNotes !== undefined && rawNotes !== null) {
    if (typeof rawNotes !== 'string') {
      issues.add('notes', 'must be a string or null');
    } else {
      const trimmed = rawNotes.trim();
      if (trimmed.length > 500) issues.add('notes', 'must be at most 500 characters');
      else notes = trimmed === '' ? null : trimmed;
    }
  }

  issues.throwIfAny();
  return {
    type: type as EntryType,
    amountCents: amountCents as number,
    categoryId: categoryId as number,
    date: date as string,
    description: description as string,
    notes,
  };
}

export function validateTransactionCreate(
  raw: unknown,
  findCategory: CategoryLookup,
): TransactionInput {
  return validateRecord(asBody(raw), findCategory);
}

export function validateTransactionPatch(
  raw: unknown,
  current: Transaction,
  findCategory: CategoryLookup,
): TransactionInput {
  const body = asBody(raw);
  const merged: Input = {
    type: current.type,
    amountCents: current.amountCents,
    categoryId: current.categoryId,
    date: current.date,
    description: current.description,
    notes: current.notes,
  };
  for (const key of WRITABLE) {
    if (has(body, key)) merged[key] = body[key];
  }
  return validateRecord(merged, findCategory);
}

export type SortKey = 'date' | '-date' | 'amount' | '-amount';

export interface TransactionFilters {
  type?: EntryType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
  sort: SortKey;
}

export interface TransactionListQuery extends TransactionFilters {
  page: number;
  pageSize: number;
}

const SORTS: readonly string[] = ['date', '-date', 'amount', '-amount'];

/** Filter + sort parameters shared by the list and CSV export endpoints. */
function parseFilters(query: Input, issues: Issues): TransactionFilters {
  const filters: TransactionFilters = { sort: '-date' };

  const type = queryString(issues, query, 'type');
  if (type !== undefined) {
    if (type === 'expense' || type === 'income') filters.type = type;
    else issues.add('type', 'must be "expense" or "income"');
  }
  const categoryId = queryInt(issues, query, 'categoryId', 1, Number.MAX_SAFE_INTEGER);
  if (categoryId !== undefined) filters.categoryId = categoryId;

  const from = queryDate(issues, query, 'from');
  const to = queryDate(issues, query, 'to');
  if (from !== undefined) filters.from = from;
  if (to !== undefined) filters.to = to;
  if (from && to && from > to) issues.add('from', 'must not be after "to"');

  const q = queryString(issues, query, 'q');
  if (q !== undefined) filters.q = q;

  const min = queryInt(issues, query, 'minAmount', 0, Number.MAX_SAFE_INTEGER);
  const max = queryInt(issues, query, 'maxAmount', 0, Number.MAX_SAFE_INTEGER);
  if (min !== undefined) filters.minAmount = min;
  if (max !== undefined) filters.maxAmount = max;
  if (min !== undefined && max !== undefined && min > max) {
    issues.add('minAmount', 'must not be greater than maxAmount');
  }

  const sort = queryString(issues, query, 'sort');
  if (sort !== undefined) {
    if (SORTS.includes(sort)) filters.sort = sort as SortKey;
    else issues.add('sort', 'must be one of date, -date, amount, -amount');
  }
  return filters;
}

export function validateTransactionList(query: Input): TransactionListQuery {
  const issues = new Issues();
  const filters = parseFilters(query, issues);
  const page = queryInt(issues, query, 'page', 1, Number.MAX_SAFE_INTEGER);
  const pageSize = queryInt(issues, query, 'pageSize', 1, 100);
  issues.throwIfAny('Invalid query parameters');
  return { ...filters, page: page ?? 1, pageSize: pageSize ?? 20 };
}

export function validateTransactionExport(query: Input): TransactionFilters {
  const issues = new Issues();
  const filters = parseFilters(query, issues);
  issues.throwIfAny('Invalid query parameters');
  return filters;
}
