import { Issues, validationError } from '../errors.js';
import type { TxType } from '../types.js';

export const MAX_CENTS = 100_000_000;
export const TX_TYPES: readonly TxType[] = ['expense', 'income'];

export type Body = Record<string, unknown>;

export function isPlainObject(value: unknown): value is Body {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Request bodies must be JSON objects. */
export function requireObjectBody(body: unknown): Body {
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body;
}

export function isTxType(value: unknown): value is TxType {
  return value === 'expense' || value === 'income';
}

export function isValidDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isValidMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Parses a path id; anything but a positive safe integer yields null. */
export function parseId(raw: string | undefined): number | null {
  if (raw === undefined || !/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

export function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

export function isCents(value: unknown): value is number {
  return isPositiveInt(value) && value <= MAX_CENTS;
}

/** Reads a required `YYYY-MM` month from the query string. */
export function requireMonthQuery(query: Record<string, unknown>, field = 'month'): string {
  const issues = new Issues();
  const value = query[field];
  if (value === undefined || value === '') issues.add(field, 'is required (format YYYY-MM)');
  else if (typeof value !== 'string' || !isValidMonth(value)) issues.add(field, 'must be a month in YYYY-MM format');
  issues.throwIfAny();
  return query[field] as string;
}

/** Parses a query-string integer. Returns undefined when absent; records an issue when invalid. */
export function queryInt(query: Record<string, unknown>, field: string, issues: Issues): number | undefined {
  const value = query[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    issues.add(field, 'must be an integer');
    return undefined;
  }
  return Number(value);
}
