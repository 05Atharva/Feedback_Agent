import type { TxType } from '../types';
import { isValidDate, parseAmount } from './format';

export type FormErrors<K extends string = string> = Partial<Record<K, string>>;

export interface TransactionFormValues {
  type: TxType;
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}

export type TransactionField = keyof TransactionFormValues;

export function validateTransaction(v: TransactionFormValues): FormErrors<TransactionField> {
  const errors: FormErrors<TransactionField> = {};
  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Type is required';
  const amount = parseAmount(v.amount);
  if (!amount.ok) errors.amount = amount.error;
  if (!v.categoryId) errors.categoryId = 'Category is required';
  if (!v.date) errors.date = 'Date is required';
  else if (!isValidDate(v.date)) errors.date = 'Enter a valid date';
  const description = v.description.trim();
  if (!description) errors.description = 'Description is required';
  else if (description.length > 120) errors.description = 'Description must be 120 characters or fewer';
  if (v.notes.length > 500) errors.notes = 'Notes must be 500 characters or fewer';
  return errors;
}

export interface CategoryFormValues {
  name: string;
  type: TxType;
  color: string;
}
export type CategoryField = keyof CategoryFormValues;

export function validateCategory(v: CategoryFormValues): FormErrors<CategoryField> {
  const errors: FormErrors<CategoryField> = {};
  const name = v.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 40) errors.name = 'Name must be 40 characters or fewer';
  if (v.type !== 'expense' && v.type !== 'income') errors.type = 'Type is required';
  if (!/^#[0-9a-fA-F]{6}$/.test(v.color)) errors.color = 'Color must be a hex value like #22c55e';
  return errors;
}

export interface BudgetFormValues {
  categoryId: string;
  limit: string;
}
export type BudgetField = keyof BudgetFormValues;

export function validateBudget(v: BudgetFormValues): FormErrors<BudgetField> {
  const errors: FormErrors<BudgetField> = {};
  if (!v.categoryId) errors.categoryId = 'Category is required';
  const limit = parseAmount(v.limit);
  if (!limit.ok) errors.limit = limit.error.replace('Amount', 'Limit');
  return errors;
}
