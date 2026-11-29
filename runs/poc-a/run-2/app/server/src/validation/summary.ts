import { Issues, queryInt, requiredQueryMonth, type Input } from './primitives.js';

export function validateTrendQuery(query: Input): { end: string; months: number } {
  const issues = new Issues();
  const end = requiredQueryMonth(issues, query, 'end');
  const months = queryInt(issues, query, 'months', 1, 24);
  issues.throwIfAny('Invalid query parameters');
  return { end: end as string, months: months ?? 6 };
}
