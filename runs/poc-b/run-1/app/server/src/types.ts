export const CATEGORY_TYPES = ['expense', 'income'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: number;
  type: CategoryType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: number;
  categoryId: number;
  month: string;
  limitCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetWithProgress extends Budget {
  categoryName: string;
  categoryColor: string;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
}

export type TransactionSort = 'date' | '-date' | 'amount' | '-amount';

export interface TransactionFilters {
  type?: CategoryType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
  sort: TransactionSort;
}
