import type { Category, EntryType } from '../models.ts';
import { Issues, ENTRY_TYPES, entryType, field, queryEnum, readBody, trimmedString, type Check } from './common.ts';

const nameCheck = trimmedString(1, 40);
const colorCheck: Check<string> = (v) =>
  typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
    ? { value: v.toLowerCase() }
    : { error: 'must be a hex color like #22c55e' };

export interface CategoryInput {
  name: string;
  type: EntryType;
  color: string;
}

export function validateCategoryCreate(rawBody: unknown): CategoryInput {
  const body = readBody(rawBody);
  const issues = new Issues();
  const name = field(body, 'name', nameCheck, issues, true);
  const type = field(body, 'type', entryType, issues, true);
  const color = field(body, 'color', colorCheck, issues, true);
  issues.throwIfAny();
  return { name: name as string, type: type as EntryType, color: color as string };
}

export function validateCategoryPatch(rawBody: unknown, current: Category): { name?: string; color?: string } {
  const body = readBody(rawBody);
  const issues = new Issues();
  const name = field(body, 'name', nameCheck, issues, false);
  const color = field(body, 'color', colorCheck, issues, false);
  if (body.type !== undefined && body.type !== current.type) {
    issues.add('type', 'cannot be changed after creation');
  }
  issues.throwIfAny();
  const patch: { name?: string; color?: string } = {};
  if (name !== undefined) patch.name = name;
  if (color !== undefined) patch.color = color;
  return patch;
}

export function validateCategoryListQuery(query: Record<string, unknown>): { type?: EntryType } {
  const issues = new Issues();
  const type = queryEnum(query, 'type', issues, ENTRY_TYPES);
  issues.throwIfAny('Invalid query parameters');
  return type ? { type } : {};
}
