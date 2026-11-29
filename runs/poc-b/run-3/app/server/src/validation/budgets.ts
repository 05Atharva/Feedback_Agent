import { Issues, centsCheck, field, idCheck, monthCheck, queryMonth, readBody } from './common.ts';

export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export function validateBudgetCreate(rawBody: unknown): BudgetInput {
  const body = readBody(rawBody);
  const issues = new Issues();
  const categoryId = field(body, 'categoryId', idCheck, issues, true);
  const month = field(body, 'month', monthCheck, issues, true);
  const limitCents = field(body, 'limitCents', centsCheck, issues, true);
  issues.throwIfAny();
  return { categoryId: categoryId as number, month: month as string, limitCents: limitCents as number };
}

export function validateBudgetPatch(rawBody: unknown): { limitCents: number } {
  const body = readBody(rawBody);
  const issues = new Issues();
  const limitCents = field(body, 'limitCents', centsCheck, issues, true);
  issues.throwIfAny();
  return { limitCents: limitCents as number };
}

export function validateMonthQuery(query: Record<string, unknown>): string {
  const issues = new Issues();
  const month = queryMonth(query, 'month', issues, true);
  issues.throwIfAny('Invalid query parameters');
  return month as string;
}

export function validateTrendQuery(query: Record<string, unknown>): { end: string; months: number } {
  const issues = new Issues();
  const end = queryMonth(query, 'end', issues, true);
  const rawMonths = query.months;
  let months = 6;
  if (rawMonths !== undefined && rawMonths !== '') {
    if (
      typeof rawMonths !== 'string' ||
      !/^\d{1,3}$/.test(rawMonths) ||
      Number(rawMonths) < 1 ||
      Number(rawMonths) > 24
    ) {
      issues.add('months', 'must be an integer between 1 and 24');
    } else {
      months = Number(rawMonths);
    }
  }
  issues.throwIfAny('Invalid query parameters');
  return { end: end as string, months };
}
