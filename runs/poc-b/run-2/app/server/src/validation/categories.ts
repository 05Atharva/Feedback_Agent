import type { FieldIssue } from '../errors';
import type { TxType } from '../types';
import { isObject, isTxType, requireBody, throwIfIssues } from './common';

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const TYPE_MSG = "must be 'expense' or 'income'";

function checkName(v: unknown, issues: FieldIssue[]): string | undefined {
  if (typeof v !== 'string') {
    issues.push({ field: 'name', message: 'must be a string' });
    return undefined;
  }
  const name = v.trim();
  if (name.length < 1 || name.length > 40) {
    issues.push({ field: 'name', message: 'must be 1-40 characters' });
    return undefined;
  }
  return name;
}

function checkColor(v: unknown, issues: FieldIssue[]): string | undefined {
  if (typeof v !== 'string' || !COLOR_RE.test(v)) {
    issues.push({ field: 'color', message: 'must be a #RRGGBB hex color' });
    return undefined;
  }
  return v.toLowerCase();
}

export interface CategoryInput {
  name: string;
  type: TxType;
  color: string;
}

export function parseCreateCategory(body: unknown): CategoryInput {
  const b = requireBody(body);
  const issues: FieldIssue[] = [];
  const name = checkName(b.name, issues);
  const color = checkColor(b.color, issues);
  if (!isTxType(b.type)) issues.push({ field: 'type', message: TYPE_MSG });
  throwIfIssues(issues);
  return {
    name: name as string,
    type: b.type as TxType,
    color: color as string,
  };
}

export interface CategoryPatch {
  name?: string;
  color?: string;
  type?: unknown;
}

export function parsePatchCategory(body: unknown, currentType: TxType): CategoryPatch {
  const b = requireBody(body);
  const issues: FieldIssue[] = [];
  const out: CategoryPatch = {};
  if (b.name !== undefined) out.name = checkName(b.name, issues);
  if (b.color !== undefined) out.color = checkColor(b.color, issues);
  if (b.type !== undefined) {
    out.type = b.type;
    if (b.type !== currentType) {
      issues.push({
        field: 'type',
        message: 'cannot be changed after creation',
      });
    }
  }
  throwIfIssues(issues);
  return out;
}

export function parseCategoryListQuery(query: unknown): { type?: TxType } {
  const q = isObject(query) ? query : {};
  if (q.type === undefined) return {};
  if (isTxType(q.type)) return { type: q.type };
  throwIfIssues([{ field: 'type', message: TYPE_MSG }]);
  return {};
}
