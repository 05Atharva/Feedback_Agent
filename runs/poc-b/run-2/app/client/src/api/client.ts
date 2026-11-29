import type {
  ApiErrorBody,
  Budget,
  BudgetWithProgress,
  Category,
  CategoryInput,
  Paged,
  Summary,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TrendPoint,
  TxType,
} from '../types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: { field: string; message: string }[];

  constructor(status: number, code: string, message: string, details: { field: string; message: string }[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field -> first message map built from the server's `details`. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) if (!(d.field in out)) out[d.field] = d.message;
    return out;
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

type Query = Record<string, string | number | undefined | null>;

export function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    if (body?.error?.message) {
      return new ApiError(res.status, body.error.code ?? 'ERROR', body.error.message, body.error.details ?? []);
    }
  } catch {
    /* fall through to generic error */
  }
  return new ApiError(res.status, 'ERROR', `Request failed (${res.status}). Please try again.`);
}

async function send(path: string, init: RequestInit & { query?: Query } = {}): Promise<Response> {
  const { query, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}${buildQuery(query)}`, rest);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.');
  }
  if (!res.ok) throw await toApiError(res);
  return res;
}

async function request<T>(path: string, method: string, opts: { body?: unknown; query?: Query } = {}): Promise<T> {
  const hasBody = opts.body !== undefined;
  const res = await send(path, {
    method,
    query: opts.query,
    headers: hasBody ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
    body: hasBody ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function txQuery(f: TransactionFilters): Query {
  return { q: f.q?.trim(), type: f.type, categoryId: f.categoryId, from: f.from, to: f.to, sort: f.sort };
}

export const api = {
  categories: {
    list: (type?: TxType) => request<Category[]>('/categories', 'GET', { query: { type } }),
    create: (body: CategoryInput) => request<Category>('/categories', 'POST', { body }),
    update: (id: number, body: Partial<Pick<CategoryInput, 'name' | 'color'>>) =>
      request<Category>(`/categories/${id}`, 'PATCH', { body }),
    remove: (id: number) => request<void>(`/categories/${id}`, 'DELETE'),
  },
  transactions: {
    list: (f: TransactionFilters, page: number, pageSize = 20) =>
      request<Paged<Transaction>>('/transactions', 'GET', { query: { ...txQuery(f), page, pageSize } }),
    create: (body: TransactionInput) => request<Transaction>('/transactions', 'POST', { body }),
    update: (id: number, body: Partial<TransactionInput>) => request<Transaction>(`/transactions/${id}`, 'PATCH', { body }),
    remove: (id: number) => request<void>(`/transactions/${id}`, 'DELETE'),
    exportCsv: async (f: TransactionFilters): Promise<Blob> => {
      const res = await send('/transactions/export.csv', { method: 'GET', query: txQuery(f) });
      return res.blob();
    },
  },
  budgets: {
    list: (month: string) => request<BudgetWithProgress[]>('/budgets', 'GET', { query: { month } }),
    create: (body: { categoryId: number; month: string; limitCents: number }) => request<Budget>('/budgets', 'POST', { body }),
    update: (id: number, limitCents: number) => request<Budget>(`/budgets/${id}`, 'PATCH', { body: { limitCents } }),
    remove: (id: number) => request<void>(`/budgets/${id}`, 'DELETE'),
  },
  summary: {
    get: (month: string) => request<Summary>('/summary', 'GET', { query: { month } }),
    trend: (end: string, months = 6) => request<TrendPoint[]>('/summary/trend', 'GET', { query: { end, months } }),
  },
};
