import type { Category, TxType } from "../api/types";
import { MAX_CENTS, decimalToCents } from "./money";
import { isValidDate } from "./dates";

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export function validateAmount(input: string, noun: string): string | undefined {
  if (!input.trim()) return `${noun} is required.`;
  const cents = decimalToCents(input);
  if (cents === null) return `Enter ${noun.toLowerCase()} as a number like 12.50 (max 2 decimals).`;
  if (cents < 1) return `${noun} must be greater than 0.`;
  if (cents > MAX_CENTS) return `${noun} cannot exceed $1,000,000.00.`;
  return undefined;
}

export interface TransactionFormValues {
  type: TxType;
  amount: string;
  categoryId: string;
  date: string;
  description: string;
  notes: string;
}
export type TransactionField = keyof TransactionFormValues;

export function validateTransactionForm(
  v: TransactionFormValues,
  categories: Category[],
): FieldErrors<TransactionField> {
  const errors: FieldErrors<TransactionField> = {};
  if (v.type !== "expense" && v.type !== "income") errors.type = "Choose expense or income.";
  const amountError = validateAmount(v.amount, "Amount");
  if (amountError) errors.amount = amountError;
  if (!v.categoryId) {
    errors.categoryId = "Choose a category.";
  } else {
    const cat = categories.find((c) => String(c.id) === v.categoryId);
    if (!cat) errors.categoryId = "Choose a category.";
    else if (cat.type !== v.type) errors.categoryId = `Choose an ${v.type} category.`;
  }
  if (!v.date) errors.date = "Date is required.";
  else if (!isValidDate(v.date)) errors.date = "Enter a valid date.";
  const description = v.description.trim();
  if (!description) errors.description = "Description is required.";
  else if (description.length > 120) errors.description = "Description must be 120 characters or fewer.";
  if (v.notes.length > 500) errors.notes = "Notes must be 500 characters or fewer.";
  return errors;
}

export interface CategoryFormValues {
  name: string;
  type: TxType;
  color: string;
}
export type CategoryField = keyof CategoryFormValues;

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function validateCategoryForm(v: CategoryFormValues): FieldErrors<CategoryField> {
  const errors: FieldErrors<CategoryField> = {};
  const name = v.name.trim();
  if (!name) errors.name = "Name is required.";
  else if (name.length > 40) errors.name = "Name must be 40 characters or fewer.";
  if (v.type !== "expense" && v.type !== "income") errors.type = "Choose expense or income.";
  if (!HEX_COLOR.test(v.color.trim())) errors.color = "Enter a color like #4f46e5.";
  return errors;
}

export interface BudgetFormValues {
  categoryId: string;
  limit: string;
}
export type BudgetField = keyof BudgetFormValues;

export function validateBudgetForm(v: BudgetFormValues): FieldErrors<BudgetField> {
  const errors: FieldErrors<BudgetField> = {};
  if (!v.categoryId) errors.categoryId = "Choose an expense category.";
  const limitError = validateAmount(v.limit, "Limit");
  if (limitError) errors.limit = limitError;
  return errors;
}
