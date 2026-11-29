import { Issues } from './common.js';
import { queryInt, queryMonth } from './query.js';

export function validateMonthQuery(query: Record<string, unknown>): string {
  const issues = new Issues();
  const month = queryMonth(query.month, 'month', issues, true);
  issues.throwIfAny('Invalid query parameters');
  return month as string;
}

export interface TrendQuery {
  end: string;
  months: number;
}

export function validateTrendQuery(query: Record<string, unknown>): TrendQuery {
  const issues = new Issues();
  const end = queryMonth(query.end, 'end', issues, true);
  const months = queryInt(query.months, 'months', issues, { min: 1, max: 24 }) ?? 6;
  issues.throwIfAny('Invalid query parameters');
  return { end: end as string, months };
}
