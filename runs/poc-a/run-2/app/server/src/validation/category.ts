import type { Category, EntryType } from '../types.js';
import { asBody, entryType, has, Issues, requiredText, type Input } from './primitives.js';

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface CategoryInput {
  name: string;
  type: EntryType;
  color: string;
}

function color(issues: Issues, value: unknown): string | undefined {
  if (typeof value !== 'string' || !COLOR_RE.test(value)) {
    issues.add('color', 'must be a hex color like #22c55e');
    return undefined;
  }
  return value.toLowerCase();
}

export function validateCategoryCreate(raw: unknown): CategoryInput {
  const body = asBody(raw);
  const issues = new Issues();
  const name = requiredText(issues, 'name', body.name, 40);
  const type = entryType(issues, 'type', body.type);
  const col = color(issues, body.color);
  issues.throwIfAny();
  return { name: name as string, type: type as EntryType, color: col as string };
}

/** Validates a PATCH and returns the resulting writable values (type is never changed). */
export function validateCategoryPatch(
  raw: unknown,
  current: Category,
): { name: string; color: string } {
  const body: Input = asBody(raw);
  const issues = new Issues();
  let name = current.name;
  let col = current.color;
  if (has(body, 'name')) name = requiredText(issues, 'name', body.name, 40) ?? name;
  if (has(body, 'color')) col = color(issues, body.color) ?? col;
  if (has(body, 'type') && body.type !== current.type) {
    issues.add('type', 'cannot be changed after creation');
  }
  issues.throwIfAny();
  return { name, color: col };
}
