import type { FieldIssue } from '../errors';
import {
  isCents,
  isObject,
  isValidMonth,
  parseQueryInt,
  requireBody,
  throwIfIssues,
} from './common';

const MONTH_MSG = 'must be a month in YYYY-MM format';
const LIMIT_MSG = 'must be an integer between 1 and 100000000';

export function parseMonthQuery(query: unknown): string {
  const q = isObject(query) ? query : {};
  if (typeof q.month !== 'string' || !isValidMonth(q.month)) {
    throwIfIssues([
      {
        field: 'month',
        message: q.month === undefined ? 'is required (YYYY-MM)' : MONTH_MSG,
      },
    ]);
  }
  return q.month as string;
}

export function parseTrendQuery(query: unknown): {
  end: string;
  months: number;
} {
  const q = isObject(query) ? query : {};
  const issues: FieldIssue[] = [];
  if (typeof q.end !== 'string' || !isValidMonth(q.end)) {
    issues.push({
      field: 'end',
      message: q.end === undefined ? 'is required (YYYY-MM)' : MONTH_MSG,
    });
  }
  let months = 6;
  if (q.months !== undefined) {
    const n = parseQueryInt(q.months);
    if (n === null || n < 1 || n > 24) {
      issues.push({
        field: 'months',
        message: 'must be an integer between 1 and 24',
      });
    } else months = n;
  }
  throwIfIssues(issues);
  return { end: q.end as string, months };
}

export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export function parseCreateBudget(
  body: unknown,
  getCategory: (id: number) => { type: string } | undefined,
): BudgetInput {
  const b = requireBody(body);
  const issues: FieldIssue[] = [];
  if (typeof b.categoryId !== 'number' || !Number.isSafeInteger(b.categoryId) || b.categoryId < 1) {
    issues.push({ field: 'categoryId', message: 'must be a positive integer' });
  } else {
    const category = getCategory(b.categoryId);
    if (!category) {
      issues.push({ field: 'categoryId', message: 'category does not exist' });
    } else if (category.type !== 'expense') {
      issues.push({
        field: 'categoryId',
        message: 'budgets can only be set for expense categories',
      });
    }
  }
  if (typeof b.month !== 'string' || !isValidMonth(b.month)) {
    issues.push({ field: 'month', message: MONTH_MSG });
  }
  if (!isCents(b.limitCents)) issues.push({ field: 'limitCents', message: LIMIT_MSG });
  throwIfIssues(issues);
  return {
    categoryId: b.categoryId as number,
    month: b.month as string,
    limitCents: b.limitCents as number,
  };
}

export function parsePatchBudget(body: unknown): { limitCents: number } {
  const b = requireBody(body);
  if (!isCents(b.limitCents)) throwIfIssues([{ field: 'limitCents', message: LIMIT_MSG }]);
  return { limitCents: b.limitCents as number };
}
