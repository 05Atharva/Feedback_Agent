import {
  Issues,
  TRANSACTION_TYPES,
  checkEnum,
  checkTrimmedString,
  has,
  requireObjectBody,
  type CategoryType,
} from './common.js';

export interface CategoryInput {
  name: string;
  type: CategoryType;
  color: string;
}

export interface CategoryPatch {
  name?: string;
  color?: string;
}

/** Validates a #RRGGBB color and returns it lower-cased. */
export function checkColor(value: unknown, issues: Issues): string | undefined {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) {
    issues.add('color', 'must be a hex color like #22c55e');
    return undefined;
  }
  return value.toLowerCase();
}

function requireField(obj: Record<string, unknown>, key: string, issues: Issues): boolean {
  if (!has(obj, key) || obj[key] === null) {
    issues.add(key, 'is required');
    return false;
  }
  return true;
}

export function validateCategoryCreate(body: unknown): CategoryInput {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const name = requireField(obj, 'name', issues) ? checkTrimmedString(obj.name, 'name', 1, 40, issues) : undefined;
  const type = requireField(obj, 'type', issues) ? checkEnum(obj.type, 'type', TRANSACTION_TYPES, issues) : undefined;
  const color = requireField(obj, 'color', issues) ? checkColor(obj.color, issues) : undefined;
  issues.throwIfAny();
  return { name: name as string, type: type as CategoryType, color: color as string };
}

export function validateCategoryPatch(body: unknown, currentType: CategoryType): CategoryPatch {
  const obj = requireObjectBody(body);
  const issues = new Issues();
  const patch: CategoryPatch = {};
  if (has(obj, 'name')) {
    const name = checkTrimmedString(obj.name, 'name', 1, 40, issues);
    if (name !== undefined) patch.name = name;
  }
  if (has(obj, 'color')) {
    const color = checkColor(obj.color, issues);
    if (color !== undefined) patch.color = color;
  }
  if (has(obj, 'type') && obj.type !== currentType) {
    issues.add('type', 'cannot be changed after creation');
  }
  issues.throwIfAny();
  return patch;
}
