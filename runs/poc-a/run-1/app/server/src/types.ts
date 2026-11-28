export type TxType = 'expense' | 'income';

export interface Category {
  id: number;
  name: string;
  type: TxType;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: number;
  type: TxType;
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

export type TxSort = 'date' | '-date' | 'amount' | '-amount';

export interface TxFilters {
  type?: TxType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
}
