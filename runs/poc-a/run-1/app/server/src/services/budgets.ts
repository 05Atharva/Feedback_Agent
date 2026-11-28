import type { Db } from '../db.js';
import { conflict, notFound, validationError } from '../errors.js';
import * as repo from '../repositories/budgets.js';
import { getCategory } from '../repositories/categories.js';
import type { Budget, BudgetWithProgress } from '../types.js';
import type { NewBudget } from '../validation/budgets.js';

export function listBudgets(db: Db, month: string): BudgetWithProgress[] {
  return repo.listBudgetsWithProgress(db, month);
}

export function requireBudget(db: Db, id: number | null): Budget {
  const budget = id === null ? undefined : repo.getBudget(db, id);
  if (!budget) throw notFound('Budget');
  return budget;
}

export function createBudget(db: Db, input: NewBudget): Budget {
  const category = getCategory(db, input.categoryId);
  if (!category) {
    throw validationError([{ field: 'categoryId', message: 'category does not exist' }]);
  }
  if (category.type !== 'expense') {
    throw validationError([{ field: 'categoryId', message: 'budgets can only be set for expense categories' }]);
  }
  if (repo.findBudget(db, input.categoryId, input.month)) {
    throw conflict(`A budget for "${category.name}" in ${input.month} already exists.`);
  }
  return repo.insertBudget(db, input);
}

export function changeBudgetLimit(db: Db, budget: Budget, limitCents: number): Budget {
  return repo.updateBudgetLimit(db, budget.id, limitCents);
}

export function removeBudget(db: Db, budget: Budget): void {
  repo.deleteBudget(db, budget.id);
}
