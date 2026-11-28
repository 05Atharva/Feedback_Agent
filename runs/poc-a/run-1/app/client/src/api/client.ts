import type {
  ApiErrorBody,
  Budget,
  BudgetWithProgress,
  Category,
  FieldDetail,
  Summary,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionPage,
  Trend,
  TxType,
} from '../types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldDetail[];

  constructor(status: number, code: string, message: string, details: FieldDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Turns any thrown value into a message that is safe to show to a person. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

function parseErrorBody(status: number, text: string): ApiError {
  try {
    const body = JSON.parse(text) as Partial<ApiErrorBody> | null;
    const e = body?.error;
    if (e && typeof e.message === 'string') {
      const details = Array.isArray(e.details)
        ? e.details.filter((d) => d && typeof d.field === 'string' && typeof d.message === 'string')
        : [];
      return new ApiError(status, typeof e.code === 'string' ? e.code : 'UNKNOWN', e.message, details);
    }
  } catch {
    // fall through to the generic message
  }
  return new ApiError(
    status,
    'UNKNOWN',
    `The server returned an unexpected response (HTTP ${status}). Please try again.`,
  );
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!res.ok) throw parseErrorBody(res.status, text);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(res.status, 'UNKNOWN', 'The server sent a response that could not be read.');
  }
}

type Params = Record<string, string | number | null | undefined>;

export function queryString(params: Params): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const PAGE_SIZE = 20;

function filterParams(f: TransactionFilters): Params {
  return {
    q: f.q.trim(),
    type: f.type,
    categoryId: f.categoryId,
    from: f.from,
    to: f.to,
    sort: f.sort,
  };
}

export function exportUrl(f: TransactionFilters): string {
  return `/api/transactions/export.csv${queryString(filterParams(f))}`;
}

export const api = {
  listCategories: (type?: TxType) =>
    request<Category[]>('GET', `/api/categories${queryString({ type })}`),
  createCategory: (input: { name: string; type: TxType; color: string }) =>
    request<Category>('POST', '/api/categories', input),
  updateCategory: (id: number, input: { name?: string; color?: string }) =>
    request<Category>('PATCH', `/api/categories/${id}`, input),
  deleteCategory: (id: number) => request<void>('DELETE', `/api/categories/${id}`),

  listTransactions: (f: TransactionFilters, page: number, pageSize = PAGE_SIZE) =>
    request<TransactionPage>(
      'GET',
      `/api/transactions${queryString({ ...filterParams(f), page, pageSize })}`,
    ),
  createTransaction: (input: TransactionInput) =>
    request<Transaction>('POST', '/api/transactions', input),
  updateTransaction: (id: number, input: Partial<TransactionInput>) =>
    request<Transaction>('PATCH', `/api/transactions/${id}`, input),
  deleteTransaction: (id: number) => request<void>('DELETE', `/api/transactions/${id}`),

  listBudgets: (month: string) =>
    request<BudgetWithProgress[]>('GET', `/api/budgets${queryString({ month })}`),
  createBudget: (input: { categoryId: number; month: string; limitCents: number }) =>
    request<Budget>('POST', '/api/budgets', input),
  updateBudget: (id: number, input: { limitCents: number }) =>
    request<Budget>('PATCH', `/api/budgets/${id}`, input),
  deleteBudget: (id: number) => request<void>('DELETE', `/api/budgets/${id}`),

  summary: (month: string) => request<Summary>('GET', `/api/summary${queryString({ month })}`),
  trend: (end: string, months = 6) =>
    request<Trend>('GET', `/api/summary/trend${queryString({ end, months })}`),
};
