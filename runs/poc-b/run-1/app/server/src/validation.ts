import { ErrorDetail, validationError } from './errors.js';
import { CATEGORY_TYPES, CategoryType, TransactionFilters, TransactionSort } from './types.js';
import { isValidDate, isValidMonth } from './util/dates.js';

export const MAX_CENTS = 100_000_000;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SORTS: readonly TransactionSort[] = ['date', '-date', 'amount', '-amount'];

type Raw = Record<string, unknown>;

export function isPlainObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Positive integer path id, or null when the segment is not one. */
export function parseId(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

export function requireBody(body: unknown): Raw {
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body;
}

function has(body: Raw, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined;
}

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v);
}

function checkType(v: unknown, field: string, details: ErrorDetail[]): CategoryType | undefined {
  if (typeof v === 'string' && (CATEGORY_TYPES as readonly string[]).includes(v)) {
    return v as CategoryType;
  }
  details.push({ field, message: 'must be "expense" or "income"' });
  return undefined;
}

function checkTrimmed(
  v: unknown,
  field: string,
  max: number,
  details: ErrorDetail[],
): string | undefined {
  if (typeof v !== 'string') {
    details.push({ field, message: 'must be a string' });
    return undefined;
  }
  const trimmed = v.trim();
  if (trimmed.length < 1 || trimmed.length > max) {
    details.push({ field, message: `must be between 1 and ${max} characters` });
    return undefined;
  }
  return trimmed;
}

function checkColor(v: unknown, details: ErrorDetail[]): string | undefined {
  if (typeof v !== 'string' || !COLOR_RE.test(v)) {
    details.push({ field: 'color', message: 'must be a hex color like #RRGGBB' });
    return undefined;
  }
  return v.toLowerCase();
}

function checkCents(v: unknown, field: string, details: ErrorDetail[]): number | undefined {
  if (!isInt(v) || v < 1 || v > MAX_CENTS) {
    details.push({ field, message: `must be an integer between 1 and ${MAX_CENTS}` });
    return undefined;
  }
  return v;
}

function checkPositiveInt(v: unknown, field: string, details: ErrorDetail[]): number | undefined {
  if (!isInt(v) || v < 1) {
    details.push({ field, message: 'must be a positive integer' });
    return undefined;
  }
  return v;
}

function checkDate(v: unknown, details: ErrorDetail[]): string | undefined {
  if (typeof v !== 'string' || !isValidDate(v)) {
    details.push({ field: 'date', message: 'must be a valid date in YYYY-MM-DD format' });
    return undefined;
  }
  return v;
}

function checkMonth(v: unknown, field: string, details: ErrorDetail[]): string | undefined {
  if (typeof v !== 'string' || !isValidMonth(v)) {
    details.push({ field, message: 'must be a valid month in YYYY-MM format' });
    return undefined;
  }
  return v;
}

function checkNotes(v: unknown, details: ErrorDetail[]): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== 'string') {
    details.push({ field: 'notes', message: 'must be a string or null' });
    return undefined;
  }
  if (v.length > 500) {
    details.push({ field: 'notes', message: 'must be at most 500 characters' });
    return undefined;
  }
  const trimmed = v.trim();
  return trimmed === '' ? null : trimmed;
}

function finish(details: ErrorDetail[]): void {
  if (details.length > 0) throw validationError(details);
}

function required(body: Raw, key: string, details: ErrorDetail[]): boolean {
  if (has(body, key)) return true;
  details.push({ field: key, message: 'is required' });
  return false;
}

// ---------- categories ----------

export interface CategoryInput {
  name: string;
  type: CategoryType;
  color: string;
}

export function parseCategoryCreate(raw: unknown): CategoryInput {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const name = required(body, 'name', details)
    ? checkTrimmed(body.name, 'name', 40, details)
    : undefined;
  const type = required(body, 'type', details) ? checkType(body.type, 'type', details) : undefined;
  const color = required(body, 'color', details) ? checkColor(body.color, details) : undefined;
  finish(details);
  return { name: name!, type: type!, color: color! };
}

export function parseCategoryPatch(
  raw: unknown,
  currentType: CategoryType,
): { name?: string; color?: string } {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const patch: { name?: string; color?: string } = {};
  if (has(body, 'name')) patch.name = checkTrimmed(body.name, 'name', 40, details);
  if (has(body, 'color')) patch.color = checkColor(body.color, details);
  if (has(body, 'type') && body.type !== currentType) {
    details.push({ field: 'type', message: 'cannot be changed after creation' });
  }
  finish(details);
  return patch;
}

function optionalQueryString(query: Raw, key: string, details: ErrorDetail[]): string | undefined {
  const v = query[key];
  if (v === undefined || v === '') return undefined;
  if (typeof v !== 'string') {
    details.push({ field: key, message: 'must be a single value' });
    return undefined;
  }
  return v;
}

export function parseCategoryListQuery(query: Raw): { type?: CategoryType } {
  const details: ErrorDetail[] = [];
  const type = optionalQueryString(query, 'type', details);
  const parsed = type === undefined ? undefined : checkType(type, 'type', details);
  finish(details);
  return { type: parsed };
}

// ---------- transactions ----------

export interface TransactionFields {
  type: CategoryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

export function parseTransactionCreate(raw: unknown): TransactionFields {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const type = required(body, 'type', details) ? checkType(body.type, 'type', details) : undefined;
  const amountCents = required(body, 'amountCents', details)
    ? checkCents(body.amountCents, 'amountCents', details)
    : undefined;
  const categoryId = required(body, 'categoryId', details)
    ? checkPositiveInt(body.categoryId, 'categoryId', details)
    : undefined;
  const date = required(body, 'date', details) ? checkDate(body.date, details) : undefined;
  const description = required(body, 'description', details)
    ? checkTrimmed(body.description, 'description', 120, details)
    : undefined;
  const notes = has(body, 'notes') ? checkNotes(body.notes, details) : null;
  finish(details);
  return {
    type: type!,
    amountCents: amountCents!,
    categoryId: categoryId!,
    date: date!,
    description: description!,
    notes: notes ?? null,
  };
}

/** Validates the provided fields only; the caller merges with the stored record. */
export function parseTransactionPatch(raw: unknown): Partial<TransactionFields> {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const patch: Partial<TransactionFields> = {};
  if (has(body, 'type')) patch.type = checkType(body.type, 'type', details);
  if (has(body, 'amountCents')) {
    patch.amountCents = checkCents(body.amountCents, 'amountCents', details);
  }
  if (has(body, 'categoryId')) {
    patch.categoryId = checkPositiveInt(body.categoryId, 'categoryId', details);
  }
  if (has(body, 'date')) patch.date = checkDate(body.date, details);
  if (has(body, 'description')) {
    patch.description = checkTrimmed(body.description, 'description', 120, details);
  }
  if (has(body, 'notes')) patch.notes = checkNotes(body.notes, details);
  finish(details);
  return patch;
}

function queryInt(
  query: Raw,
  key: string,
  details: ErrorDetail[],
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number | undefined {
  const v = optionalQueryString(query, key, details);
  if (v === undefined) return undefined;
  const n = /^\d+$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `at least ${min}` : `between ${min} and ${max}`;
    details.push({ field: key, message: `must be an integer ${range}` });
    return undefined;
  }
  return n;
}

function queryDate(query: Raw, key: string, details: ErrorDetail[]): string | undefined {
  const v = optionalQueryString(query, key, details);
  if (v === undefined) return undefined;
  if (!isValidDate(v)) {
    details.push({ field: key, message: 'must be a valid date in YYYY-MM-DD format' });
    return undefined;
  }
  return v;
}

export interface TransactionListQuery {
  filters: TransactionFilters;
  page: number;
  pageSize: number;
}

export function parseTransactionQuery(query: Raw): TransactionListQuery {
  const details: ErrorDetail[] = [];
  const typeRaw = optionalQueryString(query, 'type', details);
  const type = typeRaw === undefined ? undefined : checkType(typeRaw, 'type', details);
  const categoryId = queryInt(query, 'categoryId', details, 1);
  const from = queryDate(query, 'from', details);
  const to = queryDate(query, 'to', details);
  if (from && to && from > to) {
    details.push({ field: 'from', message: 'must not be after the end date (to)' });
  }
  const q = optionalQueryString(query, 'q', details);
  const minAmount = queryInt(query, 'minAmount', details, 0);
  const maxAmount = queryInt(query, 'maxAmount', details, 0);
  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) {
    details.push({ field: 'minAmount', message: 'must not be greater than maxAmount' });
  }
  let sort: TransactionSort = '-date';
  const sortRaw = optionalQueryString(query, 'sort', details);
  if (sortRaw !== undefined) {
    if ((SORTS as readonly string[]).includes(sortRaw)) sort = sortRaw as TransactionSort;
    else details.push({ field: 'sort', message: `must be one of ${SORTS.join(', ')}` });
  }
  const page = queryInt(query, 'page', details, 1) ?? 1;
  const pageSize = queryInt(query, 'pageSize', details, 1, 100) ?? 20;
  finish(details);
  return {
    filters: { type, categoryId, from, to, q, minAmount, maxAmount, sort },
    page,
    pageSize,
  };
}

// ---------- budgets ----------

export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export function parseBudgetCreate(raw: unknown): BudgetInput {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const categoryId = required(body, 'categoryId', details)
    ? checkPositiveInt(body.categoryId, 'categoryId', details)
    : undefined;
  const month = required(body, 'month', details)
    ? checkMonth(body.month, 'month', details)
    : undefined;
  const limitCents = required(body, 'limitCents', details)
    ? checkCents(body.limitCents, 'limitCents', details)
    : undefined;
  finish(details);
  return { categoryId: categoryId!, month: month!, limitCents: limitCents! };
}

export function parseBudgetPatch(raw: unknown): { limitCents: number } {
  const body = requireBody(raw);
  const details: ErrorDetail[] = [];
  const limitCents = required(body, 'limitCents', details)
    ? checkCents(body.limitCents, 'limitCents', details)
    : undefined;
  finish(details);
  return { limitCents: limitCents! };
}

export function parseMonthQuery(query: Raw, key = 'month'): string {
  const details: ErrorDetail[] = [];
  const v = query[key];
  let month: string | undefined;
  if (v === undefined || v === '') details.push({ field: key, message: 'is required' });
  else month = checkMonth(v, key, details);
  finish(details);
  return month!;
}

export function parseTrendQuery(query: Raw): { end: string; months: number } {
  const details: ErrorDetail[] = [];
  const endRaw = query.end;
  let end: string | undefined;
  if (endRaw === undefined || endRaw === '') details.push({ field: 'end', message: 'is required' });
  else end = checkMonth(endRaw, 'end', details);
  const months = queryInt(query, 'months', details, 1, 24) ?? 6;
  finish(details);
  return { end: end!, months };
}
