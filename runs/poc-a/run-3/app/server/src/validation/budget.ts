import { Issues, checkCents, checkMonth, checkPositiveInt, has, requireObjectBody } from './common.js';

export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

function requireField(obj: Record<string, unknown>, key: string, issues: Issues): boolean {
  if (!has(obj, key) || obj[key] === null) {
    issues.add(key, 'is required');
    return false;
  }
  return true;
}

export function validateBudgetCreate(body: unknown): BudgetInput {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const categoryId = requireField(obj, 'categoryId', issues)
    ? checkPositiveInt(obj.categoryId, 'categoryId', issues)
    : undefined;
  const month = requireField(obj, 'month', issues) ? checkMonth(obj.month, 'month', issues) : undefined;
  const limitCents = requireField(obj, 'limitCents', issues)
    ? checkCents(obj.limitCents, 'limitCents', issues)
    : undefined;
  issues.throwIfAny();
  return { categoryId: categoryId as number, month: month as string, limitCents: limitCents as number };
}

export function validateBudgetPatch(body: unknown): { limitCents: number } {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const limitCents = requireField(obj, 'limitCents', issues)
    ? checkCents(obj.limitCents, 'limitCents', issues)
    : undefined;
  issues.throwIfAny();
  return { limitCents: limitCents as number };
}
