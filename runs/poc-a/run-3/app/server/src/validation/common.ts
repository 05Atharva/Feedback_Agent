import { validationError, type FieldIssue } from '../errors.js';

export const MAX_CENTS = 100_000_000;
export const TRANSACTION_TYPES = ['expense', 'income'] as const;
export type CategoryType = (typeof TRANSACTION_TYPES)[number];

/** Collects field-level problems; `throwIfAny` raises a 400 VALIDATION_ERROR. */
export class Issues {
  readonly list: FieldIssue[] = [];

  add(field: string, message: string): void {
    this.list.push({ field, message });
  }

  get hasAny(): boolean {
    return this.list.length > 0;
  }

  throwIfAny(message = 'Validation failed'): void {
    if (this.hasAny) throw validationError(this.list, message);
  }
}

/** Parses a path id. Returns null unless it is a positive base-10 safe integer. */
export function parseId(raw: string | undefined): number | null {
  if (raw === undefined || !/^[1-9]\d{0,15}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The request body must be a JSON object. */
export function requireObjectBody(body: unknown): Record<string, unknown> {
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body;
}

/** True when the key is present with a value other than undefined. */
export function has(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined;
}

export function isIntegerNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function isValidMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

/** Validates a trimmed string with a length range; returns the trimmed value. */
export function checkTrimmedString(
  value: unknown,
  field: string,
  min: number,
  max: number,
  issues: Issues,
): string | undefined {
  if (typeof value !== 'string') {
    issues.add(field, 'must be a string');
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    issues.add(field, 'is required and must not be blank');
    return undefined;
  }
  if (trimmed.length > max) {
    issues.add(field, `must be at most ${max} characters`);
    return undefined;
  }
  return trimmed;
}

export function checkEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  issues: Issues,
): T | undefined {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  issues.add(field, `must be one of: ${allowed.join(', ')}`);
  return undefined;
}

export function checkCents(value: unknown, field: string, issues: Issues): number | undefined {
  if (!isIntegerNumber(value) || value < 1 || value > MAX_CENTS) {
    issues.add(field, `must be an integer between 1 and ${MAX_CENTS}`);
    return undefined;
  }
  return value;
}

export function checkPositiveInt(value: unknown, field: string, issues: Issues): number | undefined {
  if (!isIntegerNumber(value) || value < 1) {
    issues.add(field, 'must be a positive integer');
    return undefined;
  }
  return value;
}

export function checkDate(value: unknown, field: string, issues: Issues): string | undefined {
  if (!isValidDate(value)) {
    issues.add(field, 'must be a valid date in YYYY-MM-DD format');
    return undefined;
  }
  return value;
}

export function checkMonth(value: unknown, field: string, issues: Issues): string | undefined {
  if (!isValidMonth(value)) {
    issues.add(field, 'must be a valid month in YYYY-MM format');
    return undefined;
  }
  return value;
}

/** Adds `delta` months to a `YYYY-MM` string. */
export function addMonths(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const index = year * 12 + (m - 1) + delta;
  const y = Math.floor(index / 12);
  const mm = (index % 12) + 1;
  return `${String(y).padStart(4, '0')}-${String(mm).padStart(2, '0')}`;
}

/** Case-insensitive name comparison; ties are broken by id. */
export function compareByName(a: { name: string; id: number }, b: { name: string; id: number }): number {
  const la = a.name.toLowerCase();
  const lb = b.name.toLowerCase();
  if (la < lb) return -1;
  if (la > lb) return 1;
  return a.id - b.id;
}
