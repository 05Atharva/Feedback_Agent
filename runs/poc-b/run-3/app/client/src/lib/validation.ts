import { ApiError } from '../api/client';
import type { CategoryInput, TransactionInput, TxType } from '../api/types';
import { isValidDate } from './dates';
import { parseAmountToCents } from './money';

/** Client-side validation mirroring the server rules (spec section 3). */

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

export interface TransactionFormValues {
  type: TxType;
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}

export type TransactionField = keyof TransactionFormValues;

export function validateTransaction(
  v: TransactionFormValues,
): { errors: FieldErrors<TransactionField>; value?: TransactionInput } {
  const errors: FieldErrors<TransactionField> = {};

  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Select a type';

  const amount = parseAmountToCents(v.amount);
  if (!amount.ok) errors.amount = amount.message;

  if (!v.categoryId) errors.categoryId = 'Select a category';

  if (!v.date) errors.date = 'Date is required';
  else if (!isValidDate(v.date)) errors.date = 'Enter a valid date';

  const description = v.description.trim();
  if (!description) errors.description = 'Description is required';
  else if (description.length > 120) errors.description = 'Description must be at most 120 characters';

  if (v.notes.length > 500) errors.notes = 'Notes must be at most 500 characters';

  if (Object.keys(errors).length > 0 || !amount.ok) return { errors };
  const notes = v.notes.trim();
  return {
    errors,
    value: {
      type: v.type,
      amountCents: amount.cents,
      categoryId: Number(v.categoryId),
      date: v.date,
      description,
      notes: notes === '' ? null : notes,
    },
  };
}

export interface CategoryFormValues {
  name: string;
  type: TxType;
  color: string;
}

export type CategoryField = keyof CategoryFormValues;

export function validateCategory(v: CategoryFormValues): { errors: FieldErrors<CategoryField>; value?: CategoryInput } {
  const errors: FieldErrors<CategoryField> = {};
  const name = v.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 40) errors.name = 'Name must be at most 40 characters';
  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Select a type';
  if (!/^#[0-9a-fA-F]{6}$/.test(v.color)) errors.color = 'Color must be a hex value like #22c55e';
  if (Object.keys(errors).length > 0) return { errors };
  return { errors, value: { name, type: v.type, color: v.color.toLowerCase() } };
}

export interface BudgetFormValues {
  categoryId: string;
  limit: string;
}

export type BudgetField = keyof BudgetFormValues;

export function validateBudget(v: BudgetFormValues): { errors: FieldErrors<BudgetField>; categoryId?: number; limitCents?: number } {
  const errors: FieldErrors<BudgetField> = {};
  if (!v.categoryId) errors.categoryId = 'Select a category';
  const limit = parseAmountToCents(v.limit);
  if (!limit.ok) errors.limit = limit.message.replace(/^Amount/, 'Limit');
  if (Object.keys(errors).length > 0 || !limit.ok) return { errors };
  return { errors, categoryId: Number(v.categoryId), limitCents: limit.cents };
}

/**
 * Maps a server error onto form fields. `fieldMap` translates API field names
 * (e.g. `amountCents`) to form field names (e.g. `amount`). Returns the field errors found.
 */
export function serverFieldErrors<K extends string>(
  err: unknown,
  fieldMap: Record<string, K>,
  conflictField?: K,
): FieldErrors<K> {
  const out: FieldErrors<K> = {};
  if (!(err instanceof ApiError)) return out;
  for (const d of err.details) {
    const field = fieldMap[d.field];
    if (field && !out[field]) out[field] = d.message.charAt(0).toUpperCase() + d.message.slice(1);
  }
  if (err.code === 'CONFLICT' && conflictField && !out[conflictField]) out[conflictField] = err.message;
  return out;
}
