import type { Db } from '../db.js';
import { categoryInUse, conflict, notFound } from '../errors.js';
import * as repo from '../repositories/categories.js';
import type { Category, TxType } from '../types.js';
import type { CategoryChanges, NewCategory } from '../validation/categories.js';

export function listCategories(db: Db, type?: TxType): Category[] {
  return repo.listCategories(db, type);
}

export function requireCategory(db: Db, id: number | null): Category {
  const category = id === null ? undefined : repo.getCategory(db, id);
  if (!category) throw notFound('Category');
  return category;
}

function duplicateMessage(type: TxType, name: string): string {
  return `An ${type} category named "${name}" already exists.`;
}

export function createCategory(db: Db, input: NewCategory): Category {
  if (repo.findCategoryByName(db, input.type, input.name)) {
    throw conflict(duplicateMessage(input.type, input.name));
  }
  return repo.insertCategory(db, input);
}

export function updateCategory(db: Db, current: Category, changes: CategoryChanges): Category {
  if (changes.name !== undefined && repo.findCategoryByName(db, current.type, changes.name, current.id)) {
    throw conflict(duplicateMessage(current.type, changes.name));
  }
  return repo.updateCategory(db, current.id, changes);
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function removeCategory(db: Db, category: Category): void {
  const usage = repo.categoryUsage(db, category.id);
  if (usage.transactions > 0 || usage.budgets > 0) {
    const parts: string[] = [];
    if (usage.transactions > 0) parts.push(plural(usage.transactions, 'transaction'));
    if (usage.budgets > 0) parts.push(plural(usage.budgets, 'budget'));
    throw categoryInUse(`This category is used by ${parts.join(' and ')} and can't be deleted.`);
  }
  repo.deleteCategory(db, category.id);
}
