import type { FieldIssue } from '../errors';
import { validationError } from '../errors';

export type Obj = Record<string, unknown>;

export const MAX_CENTS = 100_000_000;

export function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Requires the request body to be a JSON object. */
export function requireBody(body: unknown): Obj {
  if (!isObject(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body;
}

export function throwIfIssues(issues: FieldIssue[]): void {
  if (issues.length > 0) throw validationError(issues);
}

export function isValidDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1 || mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] ?? 0;
  return d <= dim;
}

export function isValidMonth(value: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return false;
  const mo = Number(m[2]);
  return Number(m[1]) >= 1 && mo >= 1 && mo <= 12;
}

export function isCents(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_CENTS;
}

export const isTxType = (v: unknown): v is 'expense' | 'income' =>
  v === 'expense' || v === 'income';

/** Parses a path id; returns null for anything that is not a positive safe integer. */
export function parseId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** Strict non-negative integer from a query string value. */
export function parseQueryInt(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** Adds `delta` months (may be negative) to a YYYY-MM string. */
export function shiftMonth(month: string, delta: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + delta;
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  return `${String(ny).padStart(4, '0')}-${String(nm + 1).padStart(2, '0')}`;
}
