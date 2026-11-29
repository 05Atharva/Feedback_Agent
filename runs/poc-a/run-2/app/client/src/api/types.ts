export type TxType = "expense" | "income";

export interface Category {
  id: number;
  name: string;
  type: TxType;
  color: string;
  createdAt: string;
  updatedAt: string;
}
export interface CategoryInput {
  name: string;
  type: TxType;
  color: string;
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
export interface TransactionInput {
  type: TxType;
  amountCents: number;
  categoryId: number;
  date: string;
  description: string;
  notes: string | null;
}

export type TransactionSort = "date" | "-date" | "amount" | "-amount";

export interface TransactionFilters {
  type?: TxType;
  categoryId?: number;
  from?: string;
  to?: string;
  q?: string;
  minAmount?: number;
  maxAmount?: number;
  sort?: TransactionSort;
  page?: number;
  pageSize?: number;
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
export interface BudgetInput {
  categoryId: number;
  month: string;
  limitCents: number;
}

export interface SummaryCategory {
  categoryId: number;
  name: string;
  color: string;
  totalCents: number;
}
export interface SummaryBudget {
  budgetId: number;
  categoryId: number;
  limitCents: number;
  spentCents: number;
  percentUsed: number;
}
export interface Summary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  byCategory: SummaryCategory[];
  budgets: SummaryBudget[];
}
export interface TrendPoint {
  month: string;
  incomeCents: number;
  expenseCents: number;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}
