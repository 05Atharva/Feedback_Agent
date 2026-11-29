import { Issues } from '../errors.js';
import { isCents, isPositiveInt, isValidMonth, requireObjectBody } from './common.js';

export interface NewBudget {
  categoryId: number;
  month: string;
  limitCents: number;
}

export function validateNewBudget(body: unknown): NewBudget {
  const b = requireObjectBody(body);
  const issues = new Issues();

  if (b.categoryId === undefined) issues.add('categoryId', 'is required');
  else if (!isPositiveInt(b.categoryId)) issues.add('categoryId', 'must be a positive integer');

  if (b.month === undefined) issues.add('month', 'is required');
  else if (typeof b.month !== 'string' || !isValidMonth(b.month)) issues.add('month', 'must be a month in YYYY-MM format');

  if (b.limitCents === undefined) issues.add('limitCents', 'is required');
  else if (!isCents(b.limitCents)) issues.add('limitCents', 'must be an integer between 1 and 100000000');

  issues.throwIfAny();
  return { categoryId: b.categoryId as number, month: b.month as string, limitCents: b.limitCents as number };
}

export function validateBudgetPatch(body: unknown): { limitCents: number } {
  const b = requireObjectBody(body);
  const issues = new Issues();
  if (b.limitCents === undefined) issues.add('limitCents', 'is required');
  else if (!isCents(b.limitCents)) issues.add('limitCents', 'must be an integer between 1 and 100000000');
  issues.throwIfAny();
  return { limitCents: b.limitCents as number };
}
