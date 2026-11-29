import { Issues, checkDate, checkEnum, checkMonth, TRANSACTION_TYPES, type CategoryType } from './common.js';

/** Returns the string value of a query parameter; an empty string means "not provided". */
export function queryString(raw: unknown, field: string, issues: Issues): string | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') {
    issues.add(field, 'must be a single value');
    return undefined;
  }
  return raw === '' ? undefined : raw;
}

/** Parses a non-negative integer query parameter (digits only). */
export function queryInt(
  raw: unknown,
  field: string,
  issues: Issues,
  opts: { min: number; max: number },
): number | undefined {
  const s = queryString(raw, field, issues);
  if (s === undefined) return undefined;
  const message = `must be an integer between ${opts.min} and ${opts.max}`;
  if (!/^\d{1,15}$/.test(s)) {
    issues.add(field, message);
    return undefined;
  }
  const n = Number(s);
  if (n < opts.min || n > opts.max) {
    issues.add(field, message);
    return undefined;
  }
  return n;
}

export function queryEnum<T extends string>(
  raw: unknown,
  field: string,
  allowed: readonly T[],
  issues: Issues,
): T | undefined {
  const s = queryString(raw, field, issues);
  if (s === undefined) return undefined;
  return checkEnum(s, field, allowed, issues);
}

export function queryDate(raw: unknown, field: string, issues: Issues): string | undefined {
  const s = queryString(raw, field, issues);
  return s === undefined ? undefined : checkDate(s, field, issues);
}

export function queryMonth(raw: unknown, field: string, issues: Issues, required: boolean): string | undefined {
  const before = issues.list.length;
  const s = queryString(raw, field, issues);
  if (s === undefined) {
    if (required && issues.list.length === before) issues.add(field, 'is required (YYYY-MM)');
    return undefined;
  }
  return checkMonth(s, field, issues);
}

export function queryCategoryType(raw: unknown, issues: Issues): CategoryType | undefined {
  return queryEnum(raw, 'type', TRANSACTION_TYPES, issues);
}
