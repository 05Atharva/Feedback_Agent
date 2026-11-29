import { Issues } from '../errors.js';
import type { Category, TxType } from '../types.js';
import { isTxType, requireObjectBody } from './common.js';

function checkName(value: unknown, issues: Issues): string | undefined {
  if (typeof value !== 'string') {
    issues.add('name', 'must be a string');
    return undefined;
  }
  const name = value.trim();
  if (name.length < 1 || name.length > 40) {
    issues.add('name', 'must be between 1 and 40 characters');
    return undefined;
  }
  return name;
}

function checkColor(value: unknown, issues: Issues): string | undefined {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) {
    issues.add('color', 'must be a hex color like #22c55e');
    return undefined;
  }
  return value.toLowerCase();
}

export interface NewCategory {
  name: string;
  type: TxType;
  color: string;
}

export function validateNewCategory(body: unknown): NewCategory {
  const b = requireObjectBody(body);
  const issues = new Issues();
  const name = b.name === undefined ? (issues.add('name', 'is required'), undefined) : checkName(b.name, issues);
  let type: TxType | undefined;
  if (b.type === undefined) issues.add('type', 'is required');
  else if (!isTxType(b.type)) issues.add('type', 'must be "expense" or "income"');
  else type = b.type;
  const color = b.color === undefined ? (issues.add('color', 'is required'), undefined) : checkColor(b.color, issues);
  issues.throwIfAny();
  return { name: name as string, type: type as TxType, color: color as string };
}

export interface CategoryChanges {
  name?: string;
  color?: string;
}

export function validateCategoryPatch(body: unknown, current: Category): CategoryChanges {
  const b = requireObjectBody(body);
  const issues = new Issues();
  const changes: CategoryChanges = {};
  if (b.type !== undefined && b.type !== current.type) {
    issues.add('type', 'cannot be changed after the category is created');
  }
  if (b.name !== undefined) changes.name = checkName(b.name, issues);
  if (b.color !== undefined) changes.color = checkColor(b.color, issues);
  issues.throwIfAny();
  return changes;
}

export function validateCategoryListQuery(query: Record<string, unknown>): TxType | undefined {
  const type = query.type;
  if (type === undefined) return undefined;
  if (!isTxType(type)) {
    const issues = new Issues();
    issues.add('type', 'must be "expense" or "income"');
    issues.throwIfAny();
  }
  return type as TxType;
}
