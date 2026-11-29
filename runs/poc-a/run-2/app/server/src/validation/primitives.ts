import { validationError, type FieldIssue } from '../errors.js';

export type Input = Record<string, unknown>;

export const MAX_CENTS = 100_000_000;

/** Collects field issues and throws a single 400 at the end. */
export class Issues {
  readonly list: FieldIssue[] = [];

  add(field: string, message: string): void {
    this.list.push({ field, message });
  }

  get empty(): boolean {
    return this.list.length === 0;
  }

  throwIfAny(message?: string): void {
    if (this.list.length > 0) throw validationError(this.list, message);
  }
}

/** A request body must be a JSON object; a missing body is treated as empty. */
export function asBody(body: unknown): Input {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw validationError([{ field: 'body', message: 'must be a JSON object' }]);
  }
  return body as Input;
}

export function has(obj: Input, key: string): boolean {
  return Object.hasOwn(obj, key);
}

/** Parses a path id: positive safe integer written in plain digits, otherwise null. */
export function parseId(raw: string | undefined): number | null {
  if (raw === undefined || !/^[1-9]\d*$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

export function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}

export function isCalendarDate(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] as number;
  return day <= days;
}

export function isMonth(v: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[2]);
  return Number(m[1]) >= 1 && month >= 1 && month <= 12;
}

/** Validates a required trimmed string with a length range; returns the trimmed value. */
export function requiredText(
  issues: Issues,
  field: string,
  value: unknown,
  max: number,
): string | undefined {
  if (typeof value !== 'string') {
    issues.add(field, 'is required and must be a string');
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > max) {
    issues.add(field, `must be between 1 and ${max} characters`);
    return undefined;
  }
  return trimmed;
}

export function requiredCents(issues: Issues, field: string, value: unknown): number | undefined {
  if (!isInt(value) || value < 1 || value > MAX_CENTS) {
    issues.add(field, `must be an integer between 1 and ${MAX_CENTS}`);
    return undefined;
  }
  return value;
}

export function entryType(
  issues: Issues,
  field: string,
  value: unknown,
): 'expense' | 'income' | undefined {
  if (value !== 'expense' && value !== 'income') {
    issues.add(field, 'must be "expense" or "income"');
    return undefined;
  }
  return value;
}

/** Reads a query value that must be a single string; empty string counts as absent. */
export function queryString(issues: Issues, query: Input, field: string): string | undefined {
  const v = query[field];
  if (v === undefined) return undefined;
  if (typeof v !== 'string') {
    issues.add(field, 'must be a single value');
    return undefined;
  }
  return v === '' ? undefined : v;
}

export function queryInt(
  issues: Issues,
  query: Input,
  field: string,
  min: number,
  max: number,
): number | undefined {
  const v = queryString(issues, query, field);
  if (v === undefined) return undefined;
  if (!/^\d{1,15}$/.test(v) || Number(v) < min || Number(v) > max) {
    issues.add(field, `must be an integer between ${min} and ${max}`);
    return undefined;
  }
  return Number(v);
}

export function queryDate(issues: Issues, query: Input, field: string): string | undefined {
  const v = queryString(issues, query, field);
  if (v === undefined) return undefined;
  if (!isCalendarDate(v)) {
    issues.add(field, 'must be a valid date in YYYY-MM-DD format');
    return undefined;
  }
  return v;
}

export function requiredQueryMonth(
  issues: Issues,
  query: Input,
  field: string,
): string | undefined {
  const v = queryString(issues, query, field);
  if (v === undefined) {
    issues.add(field, 'is required (YYYY-MM)');
    return undefined;
  }
  if (!isMonth(v)) {
    issues.add(field, 'must be a valid month in YYYY-MM format');
    return undefined;
  }
  return v;
}
