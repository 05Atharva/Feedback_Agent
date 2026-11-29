import type { DatabaseSync } from 'node:sqlite';
import { BudgetRepository } from './budgets.ts';
import { CategoryRepository } from './categories.ts';
import { SummaryRepository } from './summary.ts';
import { TransactionRepository } from './transactions.ts';

export interface Repositories {
  categories: CategoryRepository;
  transactions: TransactionRepository;
  budgets: BudgetRepository;
  summary: SummaryRepository;
}

export function createRepositories(db: DatabaseSync): Repositories {
  return {
    categories: new CategoryRepository(db),
    transactions: new TransactionRepository(db),
    budgets: new BudgetRepository(db),
    summary: new SummaryRepository(db),
  };
}
