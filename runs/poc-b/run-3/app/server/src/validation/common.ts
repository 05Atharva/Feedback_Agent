import { notFound, validationError, type FieldIssue } from '../errors.ts';
import type { EntryType } from '../models.ts';

export type Check<T> = (value: unknown) => { value: T } | { error: string };

export const ENTRY_TYPES: readonly EntryType[] = ['expense', 'income'];
export const MAX_CENTS = 100_000_000;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Request bodies must be JSON objects; a missing body is treated as `{}`. */
export function readBody(body: unknown): Record<string, unknown> {
  if (body === undefined) return {};
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body;
}

/** Parses a path id; non-numeric or non-positive ids are reported as NOT_FOUND. */
export function parseIdParam(raw: string | undefined, what: string): number {
  if (raw === undefined || !/^[1-9]\d{0,14}$/.test(raw)) throw notFound(what);
  return Number(raw);
}

export function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1) return false;
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isValidMonth(value: string): boolean {
  return /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export class Issues {
  readonly list: FieldIssue[] = [];
  add(field: string, message: string): void {
    this.list.push({ field, message });
  }
  throwIfAny(message = 'Validation failed'): void {
    if (this.list.length > 0) throw validationError(this.list, message);
  }
}

/** Reads `key` from `body`, applying `check`. Returns undefined when absent (adds an issue if required). */
export function field<T>(
  body: Record<string, unknown>,
  key: string,
  check: Check<T>,
  issues: Issues,
  required: boolean,
): T | undefined {
  if (!(key in body) || body[key] === undefined) {
    if (required) issues.add(key, 'is required');
    return undefined;
  }
  const result = check(body[key]);
  if ('error' in result) {
    issues.add(key, result.error);
    return undefined;
  }
  return result.value;
}

export const trimmedString =
  (min: number, max: number): Check<string> =>
  (v) => {
    if (typeof v !== 'string') return { error: 'must be a string' };
    const trimmed = v.trim();
    if (trimmed.length < min || trimmed.length > max) {
      return { error: `must be ${min}-${max} characters` };
    }
    return { value: trimmed };
  };

export const entryType: Check<EntryType> = (v) =>
  typeof v === 'string' && (ENTRY_TYPES as readonly string[]).includes(v)
    ? { value: v as EntryType }
    : { error: 'must be "expense" or "income"' };

export const intInRange =
  (min: number, max: number, label: string): Check<number> =>
  (v) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? { value: v } : { error: label };

export const centsCheck: Check<number> = intInRange(1, MAX_CENTS, `must be an integer between 1 and ${MAX_CENTS}`);
export const idCheck: Check<number> = intInRange(1, Number.MAX_SAFE_INTEGER, 'must be a positive integer');

export const dateCheck: Check<string> = (v) =>
  typeof v === 'string' && isValidDate(v) ? { value: v } : { error: 'must be a valid date in YYYY-MM-DD format' };

export const monthCheck: Check<string> = (v) =>
  typeof v === 'string' && isValidMonth(v) ? { value: v } : { error: 'must be a month in YYYY-MM format' };

/** Reads one query-string value: undefined when absent/empty, an issue when repeated or nested. */
export function queryString(query: Record<string, unknown>, key: string, issues: Issues): string | undefined {
  const raw = query[key];
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    issues.add(key, 'must be a single value');
    return undefined;
  }
  return raw === '' ? undefined : raw;
}

export function queryInt(
  query: Record<string, unknown>,
  key: string,
  issues: Issues,
  min: number,
  max: number,
): number | undefined {
  const raw = queryString(query, key, issues);
  if (raw === undefined) return undefined;
  if (!/^\d{1,15}$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    issues.add(key, `must be an integer between ${min} and ${max}`);
    return undefined;
  }
  return Number(raw);
}

export function queryEnum<T extends string>(
  query: Record<string, unknown>,
  key: string,
  issues: Issues,
  allowed: readonly T[],
): T | undefined {
  const raw = queryString(query, key, issues);
  if (raw === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(raw)) {
    issues.add(key, `must be one of: ${allowed.join(', ')}`);
    return undefined;
  }
  return raw as T;
}

export function queryDate(query: Record<string, unknown>, key: string, issues: Issues): string | undefined {
  const raw = queryString(query, key, issues);
  if (raw === undefined) return undefined;
  if (!isValidDate(raw)) {
    issues.add(key, 'must be a valid date in YYYY-MM-DD format');
    return undefined;
  }
  return raw;
}

/** Reads a YYYY-MM query value; absent/empty adds an issue when required. */
export function queryMonth(
  query: Record<string, unknown>,
  key: string,
  issues: Issues,
  required: boolean,
): string | undefined {
  const raw = query[key];
  if (raw === undefined || raw === '') {
    if (required) issues.add(key, 'is required (YYYY-MM)');
    return undefined;
  }
  if (typeof raw !== 'string' || !isValidMonth(raw)) {
    issues.add(key, 'must be a month in YYYY-MM format');
    return undefined;
  }
  return raw;
}
