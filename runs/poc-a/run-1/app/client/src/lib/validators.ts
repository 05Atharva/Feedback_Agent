import type { FieldDetail, TxType } from '../types';
import { isValidDate } from './date';
import { parseAmount } from './money';

export type Errors<K extends string> = Partial<Record<K, string>>;

export interface TransactionValues {
  type: TxType;
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}

export type TransactionField = keyof TransactionValues;

export function validateTransaction(v: TransactionValues): {
  errors: Errors<TransactionField>;
  cents: number | null;
} {
  const errors: Errors<TransactionField> = {};
  const amount = parseAmount(v.amount, 'Amount');
  if (!amount.ok) errors.amount = amount.error;
  if (!v.categoryId) errors.categoryId = 'Select a category';
  if (!v.date) errors.date = 'Date is required';
  else if (!isValidDate(v.date)) errors.date = 'Enter a valid date';
  const description = v.description.trim();
  if (!description) errors.description = 'Description is required';
  else if (description.length > 120) errors.description = 'Description must be 120 characters or fewer';
  if (v.notes.length > 500) errors.notes = 'Notes must be 500 characters or fewer';
  return { errors, cents: amount.ok ? amount.cents : null };
}

export interface CategoryValues {
  name: string;
  type: TxType;
  color: string;
}

export function validateCategory(v: CategoryValues): Errors<keyof CategoryValues> {
  const errors: Errors<keyof CategoryValues> = {};
  const name = v.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 40) errors.name = 'Name must be 40 characters or fewer';
  if (!/^#[0-9a-fA-F]{6}$/.test(v.color)) errors.color = 'Pick a valid color';
  return errors;
}

export interface BudgetValues {
  categoryId: string;
  limit: string;
}

export function validateBudget(v: BudgetValues): {
  errors: Errors<keyof BudgetValues>;
  cents: number | null;
} {
  const errors: Errors<keyof BudgetValues> = {};
  if (!v.categoryId) errors.categoryId = 'Select a category';
  const limit = parseAmount(v.limit, 'Limit');
  if (!limit.ok) errors.limit = limit.error;
  return { errors, cents: limit.ok ? limit.cents : null };
}

/**
 * Maps server `details` (keyed by API field names) onto form field names.
 * Details that match no form field are returned in `rest`.
 */
export function mapServerDetails<K extends string>(
  details: FieldDetail[],
  fieldMap: Record<string, K>,
): { errors: Errors<K>; rest: FieldDetail[] } {
  const errors: Errors<K> = {};
  const rest: FieldDetail[] = [];
  for (const d of details) {
    const key = fieldMap[d.field];
    if (key) {
      if (!errors[key]) errors[key] = d.message;
    } else rest.push(d);
  }
  return { errors, rest };
}
