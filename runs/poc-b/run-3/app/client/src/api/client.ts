import type {
  BudgetInput,
  BudgetWithProgress,
  Category,
  CategoryInput,
  Summary,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionPage,
  TrendPoint,
  TxType,
} from './types';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

/** Error thrown for every failed API call (HTTP errors and network failures). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const BASE = '/api';

/** Turns any thrown value into a message that is safe to show to the user. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

const NETWORK_MESSAGE = 'Could not reach the server. Check your connection and try again.';

async function parseError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const err = (body as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null)?.error;
  if (err && typeof err === 'object') {
    const details = Array.isArray(err.details)
      ? (err.details as unknown[]).flatMap((d) => {
          const item = d as { field?: unknown; message?: unknown } | null;
          return typeof item?.field === 'string' && typeof item.message === 'string'
            ? [{ field: item.field, message: item.message }]
            : [];
        })
      : [];
    return new ApiError(
      res.status,
      typeof err.code === 'string' ? err.code : 'UNKNOWN_ERROR',
      typeof err.message === 'string' && err.message ? err.message : `Request failed (${res.status})`,
      details,
    );
  }
  return new ApiError(res.status, 'UNKNOWN_ERROR', `Request failed (${res.status} ${res.statusText || 'error'})`);
}

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers:
        body !== undefined
          ? { 'Content-Type': 'application/json', Accept: 'application/json' }
          : { Accept: 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(res.status, 'INVALID_RESPONSE', 'The server returned an unexpected response.');
  }
}

/** Query string (with leading "?") shared by the list and CSV export endpoints. */
export function transactionQuery(f: TransactionFilters, withPaging = true): string {
  return buildQuery({
    q: f.q?.trim(),
    type: f.type,
    categoryId: f.categoryId,
    from: f.from,
    to: f.to,
    sort: f.sort,
    ...(withPaging ? { page: f.page, pageSize: f.pageSize } : {}),
  });
}

export function exportUrl(f: TransactionFilters): string {
  return `${BASE}/transactions/export.csv${transactionQuery(f, false)}`;
}

export const api = {
  categories: (type?: TxType) => request<Category[]>('GET', `/categories${buildQuery({ type })}`),
  createCategory: (input: CategoryInput) => request<Category>('POST', '/categories', input),
  updateCategory: (id: number, input: { name?: string; color?: string }) =>
    request<Category>('PATCH', `/categories/${id}`, input),
  deleteCategory: (id: number) => request<void>('DELETE', `/categories/${id}`),

  transactions: (f: TransactionFilters) => request<TransactionPage>('GET', `/transactions${transactionQuery(f)}`),
  createTransaction: (input: TransactionInput) => request<Transaction>('POST', '/transactions', input),
  updateTransaction: (id: number, input: Partial<TransactionInput>) =>
    request<Transaction>('PATCH', `/transactions/${id}`, input),
  deleteTransaction: (id: number) => request<void>('DELETE', `/transactions/${id}`),

  /** Fetches the CSV for the given filters and returns it as a Blob. */
  async exportTransactions(f: TransactionFilters): Promise<Blob> {
    let res: Response;
    try {
      res = await fetch(exportUrl(f));
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
    }
    if (!res.ok) throw await parseError(res);
    return res.blob();
  },

  budgets: (month: string) => request<BudgetWithProgress[]>('GET', `/budgets${buildQuery({ month })}`),
  createBudget: (input: BudgetInput) => request<unknown>('POST', '/budgets', input),
  updateBudget: (id: number, input: { limitCents: number }) => request<unknown>('PATCH', `/budgets/${id}`, input),
  deleteBudget: (id: number) => request<void>('DELETE', `/budgets/${id}`),

  summary: (month: string) => request<Summary>('GET', `/summary${buildQuery({ month })}`),
  trend: (end: string, months = 6) => request<TrendPoint[]>('GET', `/summary/trend${buildQuery({ end, months })}`),
};
