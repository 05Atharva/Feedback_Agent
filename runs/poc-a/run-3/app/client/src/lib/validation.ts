import { MAX_CENTS, parseAmountToCents } from './money';
import { isValidDate, isValidMonth } from './dates';
import type { ApiError } from '../api/client';
import type { TransactionType } from '../api/types';

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

const HEX = /^#[0-9a-fA-F]{6}$/;

function amountError(text: string, label: string): string | undefined {
  if (!text.trim()) return `${label} is required`;
  const cents = parseAmountToCents(text);
  if (cents === null) return `${label} must be a number with at most 2 decimal places`;
  if (cents < 1) return `${label} must be greater than 0`;
  if (cents > MAX_CENTS) return `${label} must be at most $1,000,000.00`;
  return undefined;
}

export interface TransactionFormValues {
  type: TransactionType;
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}
export type TransactionField = keyof TransactionFormValues;

export function validateTransaction(v: TransactionFormValues): FieldErrors<TransactionField> {
  const errors: FieldErrors<TransactionField> = {};
  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Type must be expense or income';
  const a = amountError(v.amount, 'Amount');
  if (a) errors.amount = a;
  if (!v.categoryId) errors.categoryId = 'Category is required';
  if (!v.date) errors.date = 'Date is required';
  else if (!isValidDate(v.date)) errors.date = 'Date must be a valid date (YYYY-MM-DD)';
  const desc = v.description.trim();
  if (!desc) errors.description = 'Description is required';
  else if (desc.length > 120) errors.description = 'Description must be at most 120 characters';
  if (v.notes.length > 500) errors.notes = 'Notes must be at most 500 characters';
  return errors;
}

export interface CategoryFormValues {
  name: string;
  type: TransactionType;
  color: string;
}
export type CategoryField = keyof CategoryFormValues;

export function validateCategory(v: CategoryFormValues): FieldErrors<CategoryField> {
  const errors: FieldErrors<CategoryField> = {};
  const name = v.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 40) errors.name = 'Name must be at most 40 characters';
  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Type must be expense or income';
  if (!HEX.test(v.color)) errors.color = 'Color must be a hex value like #22c55e';
  return errors;
}

export interface BudgetFormValues {
  categoryId: string;
  month: string;
  limit: string;
}
export type BudgetField = keyof BudgetFormValues;

export function validateBudget(v: BudgetFormValues): FieldErrors<BudgetField> {
  const errors: FieldErrors<BudgetField> = {};
  if (!v.categoryId) errors.categoryId = 'Category is required';
  if (!isValidMonth(v.month)) errors.month = 'Month must be a valid month';
  const l = amountError(v.limit, 'Limit');
  if (l) errors.limit = l;
  return errors;
}

/**
 * Map a server error onto form field errors. `fieldMap` converts API field names
 * (e.g. amountCents) to form field names (e.g. amount). `unmapped` is true when some
 * part of the error could not be shown next to a field and needs a toast instead.
 */
export function mapServerErrors<K extends string>(
  err: ApiError,
  fieldMap: Record<string, K>,
): { errors: FieldErrors<K>; unmapped: boolean } {
  const errors: FieldErrors<K> = {};
  let unmapped = err.details.length === 0 || err.code !== 'VALIDATION_ERROR';
  for (const d of err.details) {
    const key = fieldMap[d.field];
    if (key) errors[key] = d.message.charAt(0).toUpperCase() + d.message.slice(1);
    else unmapped = true;
  }
  return { errors, unmapped };
}
