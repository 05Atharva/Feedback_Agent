import type { Category } from '../types.js';
import {
  asBody,
  isInt,
  isMonth,
  Issues,
  requiredCents,
  requiredQueryMonth,
  type Input,
} from './primitives.js';

export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export function validateBudgetCreate(
  raw: unknown,
  findCategory: (id: number) => Category | undefined,
): BudgetInput {
  const body = asBody(raw);
  const issues = new Issues();

  let categoryId: number | undefined;
  if (!isInt(body.categoryId) || body.categoryId < 1) {
    issues.add('categoryId', 'must be a positive integer');
  } else {
    categoryId = body.categoryId;
    const category = findCategory(categoryId);
    if (!category) issues.add('categoryId', 'category does not exist');
    else if (category.type !== 'expense') issues.add('categoryId', 'must be an expense category');
  }

  let month: string | undefined;
  if (typeof body.month !== 'string' || !isMonth(body.month)) {
    issues.add('month', 'must be a valid month in YYYY-MM format');
  } else {
    month = body.month;
  }

  const limitCents = requiredCents(issues, 'limitCents', body.limitCents);
  issues.throwIfAny();
  return {
    categoryId: categoryId as number,
    month: month as string,
    limitCents: limitCents as number,
  };
}

export function validateBudgetPatch(raw: unknown): { limitCents: number } {
  const body = asBody(raw);
  const issues = new Issues();
  const limitCents = requiredCents(issues, 'limitCents', body.limitCents);
  issues.throwIfAny();
  return { limitCents: limitCents as number };
}

export function validateMonthQuery(query: Input): string {
  const issues = new Issues();
  const month = requiredQueryMonth(issues, query, 'month');
  issues.throwIfAny('Invalid query parameters');
  return month as string;
}
