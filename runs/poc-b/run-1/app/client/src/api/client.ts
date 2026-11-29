import type {
  Budget,
  BudgetInput,
  BudgetWithProgress,
  Category,
  CategoryInput,
  CategoryType,
  ErrorDetail,
  Summary,
  Transaction,
  TransactionInput,
  TransactionPage,
  TransactionQuery,
  TrendPoint,
} from './types';

const BASE = '/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[];

  constructor(status: number, code: string, message: string, details: ErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Message for a given server field, if the server reported one. */
  fieldMessage(field: string): string | undefined {
    return this.details.find((d) => d.field === field)?.message;
  }
}

/** Builds a friendly ApiError from a failed response. */
export async function parseError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const err = (body as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null)?.error;
  if (err && typeof err === 'object') {
    const details = Array.isArray(err.details)
      ? (err.details as unknown[]).filter(
          (d): d is ErrorDetail =>
            !!d && typeof (d as ErrorDetail).field === 'string' && typeof (d as ErrorDetail).message === 'string',
        )
      : [];
    const message =
      typeof err.message === 'string' && err.message ? err.message : 'Something went wrong. Please try again.';
    return new ApiError(res.status, typeof err.code === 'string' ? err.code : 'UNKNOWN', message, details);
  }
  const fallback =
    res.status >= 500 ? 'The server had a problem. Please try again.' : `Request failed (${res.status}).`;
  return new ApiError(res.status, 'UNKNOWN', fallback);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection and try again.');
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

const body = (data: unknown) => JSON.stringify(data);

export function transactionQueryString(q: TransactionQuery): string {
  return qs({
    type: q.type,
    categoryId: q.categoryId,
    from: q.from,
    to: q.to,
    q: q.q?.trim(),
    sort: q.sort,
    page: q.page,
    pageSize: q.pageSize,
  });
}

export const api = {
  listCategories: (type?: CategoryType) => request<Category[]>(`/categories${qs({ type })}`),
  createCategory: (input: CategoryInput) =>
    request<Category>('/categories', { method: 'POST', body: body(input) }),
  updateCategory: (id: number, input: Partial<Pick<CategoryInput, 'name' | 'color'>>) =>
    request<Category>(`/categories/${id}`, { method: 'PATCH', body: body(input) }),
  deleteCategory: (id: number) => request<void>(`/categories/${id}`, { method: 'DELETE' }),

  listTransactions: (q: TransactionQuery) =>
    request<TransactionPage>(`/transactions${transactionQueryString(q)}`),
  createTransaction: (input: TransactionInput) =>
    request<Transaction>('/transactions', { method: 'POST', body: body(input) }),
  updateTransaction: (id: number, input: Partial<TransactionInput>) =>
    request<Transaction>(`/transactions/${id}`, { method: 'PATCH', body: body(input) }),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: 'DELETE' }),
  exportUrl: (q: TransactionQuery) =>
    `${BASE}/transactions/export.csv${transactionQueryString({ ...q, page: undefined, pageSize: undefined })}`,

  listBudgets: (month: string) => request<BudgetWithProgress[]>(`/budgets${qs({ month })}`),
  createBudget: (input: BudgetInput) => request<Budget>('/budgets', { method: 'POST', body: body(input) }),
  updateBudget: (id: number, limitCents: number) =>
    request<Budget>(`/budgets/${id}`, { method: 'PATCH', body: body({ limitCents }) }),
  deleteBudget: (id: number) => request<void>(`/budgets/${id}`, { method: 'DELETE' }),

  summary: (month: string) => request<Summary>(`/summary${qs({ month })}`),
  trend: (end: string, months = 6) => request<TrendPoint[]>(`/summary/trend${qs({ end, months })}`),
};
