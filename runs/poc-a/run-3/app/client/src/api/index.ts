import { request, requestBlob } from './client';
import type {
  Budget,
  BudgetInput,
  BudgetWithProgress,
  Category,
  CategoryInput,
  Summary,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionPage,
  TransactionType,
  TrendPoint,
} from './types';

export const api = {
  categories: {
    list: (type?: TransactionType, signal?: AbortSignal) =>
      request<Category[]>('/api/categories', { query: { type }, signal }),
    create: (input: CategoryInput) => request<Category>('/api/categories', { method: 'POST', body: input }),
    update: (id: number, input: { name?: string; color?: string }) =>
      request<Category>(`/api/categories/${id}`, { method: 'PATCH', body: input }),
    remove: (id: number) => request<void>(`/api/categories/${id}`, { method: 'DELETE' }),
  },
  transactions: {
    list: (filters: TransactionFilters, signal?: AbortSignal) =>
      request<TransactionPage>('/api/transactions', { query: { ...filters }, signal }),
    create: (input: TransactionInput) => request<Transaction>('/api/transactions', { method: 'POST', body: input }),
    update: (id: number, input: Partial<TransactionInput>) =>
      request<Transaction>(`/api/transactions/${id}`, { method: 'PATCH', body: input }),
    remove: (id: number) => request<void>(`/api/transactions/${id}`, { method: 'DELETE' }),
    exportCsv: (filters: TransactionFilters) => {
      const rest = { ...filters };
      delete rest.page;
      delete rest.pageSize;
      return requestBlob('/api/transactions/export.csv', rest);
    },
  },
  budgets: {
    list: (month: string, signal?: AbortSignal) =>
      request<BudgetWithProgress[]>('/api/budgets', { query: { month }, signal }),
    create: (input: BudgetInput) => request<Budget>('/api/budgets', { method: 'POST', body: input }),
    update: (id: number, limitCents: number) =>
      request<Budget>(`/api/budgets/${id}`, { method: 'PATCH', body: { limitCents } }),
    remove: (id: number) => request<void>(`/api/budgets/${id}`, { method: 'DELETE' }),
  },
  summary: {
    get: (month: string, signal?: AbortSignal) => request<Summary>('/api/summary', { query: { month }, signal }),
    trend: (end: string, months = 6, signal?: AbortSignal) =>
      request<TrendPoint[]>('/api/summary/trend', { query: { end, months }, signal }),
  },
};

export { ApiError } from './client';
export * from './types';
