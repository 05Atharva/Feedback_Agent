import { isValidDate, isValidMonth } from './dates';
import { parseAmount } from './money';
import type { CategoryType } from '../api/types';

export type Errors<K extends string> = Partial<Record<K, string>>;

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export interface TransactionValues {
  type: CategoryType | '';
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}
export type TransactionField = keyof TransactionValues;

export function validateTransaction(v: TransactionValues): Errors<TransactionField> {
  const e: Errors<TransactionField> = {};
  if (v.type !== 'expense' && v.type !== 'income') e.type = 'Choose expense or income';
  const amt = parseAmount(v.amount);
  if (!amt.ok) e.amount = amt.error;
  if (!v.categoryId) e.categoryId = 'Choose a category';
  if (!v.date) e.date = 'Date is required';
  else if (!isValidDate(v.date)) e.date = 'Enter a valid date';
  const desc = v.description.trim();
  if (!desc) e.description = 'Description is required';
  else if (desc.length > 120) e.description = 'Description must be at most 120 characters';
  if (v.notes.length > 500) e.notes = 'Notes must be at most 500 characters';
  return e;
}

export interface CategoryValues {
  name: string;
  type: CategoryType | '';
  color: string;
}
export type CategoryField = keyof CategoryValues;

export function validateCategory(v: CategoryValues): Errors<CategoryField> {
  const e: Errors<CategoryField> = {};
  const name = v.name.trim();
  if (!name) e.name = 'Name is required';
  else if (name.length > 40) e.name = 'Name must be at most 40 characters';
  if (v.type !== 'expense' && v.type !== 'income') e.type = 'Choose expense or income';
  if (!HEX_COLOR.test(v.color)) e.color = 'Choose a valid color (#RRGGBB)';
  return e;
}

export interface BudgetValues {
  categoryId: string;
  month: string;
  limit: string;
}
export type BudgetField = keyof BudgetValues;

export function validateBudget(v: BudgetValues): Errors<BudgetField> {
  const e: Errors<BudgetField> = {};
  if (!v.categoryId) e.categoryId = 'Choose an expense category';
  if (!isValidMonth(v.month)) e.month = 'Choose a valid month';
  const lim = parseAmount(v.limit);
  if (!lim.ok) e.limit = lim.error;
  return e;
}
