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

export interface TransactionPage {
  data: Transaction[];
  page: number;
  pageSize: number;
  total: number;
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

export interface Summary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  byCategory: { categoryId: number; name: string; color: string; totalCents: number }[];
  budgets: {
    budgetId: number;
    categoryId: number;
    limitCents: number;
    spentCents: number;
    percentUsed: number;
  }[];
}

export type Trend = { month: string; incomeCents: number; expenseCents: number }[];

export interface FieldDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: FieldDetail[];
  };
}

export type SortKey = 'date' | '-date' | 'amount' | '-amount';

export interface TransactionFilters {
  q: string;
  type: '' | TxType;
  categoryId: string;
  from: string;
  to: string;
  sort: SortKey;
}

export interface TransactionInput {
  type: TxType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}
