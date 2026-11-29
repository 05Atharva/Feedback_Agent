import type {
  ApiErrorDetail,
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
  TrendPoint,
  TxType,
} from "./types";

const BASE = "/api";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Human-readable text for any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as {
      error?: { code?: string; message?: string; details?: ApiErrorDetail[] };
    };
    const e = body?.error;
    if (e) {
      return new ApiError(
        res.status,
        e.code ?? "UNKNOWN_ERROR",
        e.message ?? `Request failed (${res.status}).`,
        Array.isArray(e.details) ? e.details : [],
      );
    }
  } catch {
    /* fall through to generic */
  }
  return new ApiError(res.status, "UNKNOWN_ERROR", `Request failed (${res.status}).`);
}

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    return await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Check your connection and try again.");
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body);
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

function filterParams(f: TransactionFilters) {
  return {
    type: f.type,
    categoryId: f.categoryId,
    from: f.from,
    to: f.to,
    q: f.q,
    minAmount: f.minAmount,
    maxAmount: f.maxAmount,
    sort: f.sort,
  };
}

export const api = {
  listCategories: (type?: TxType) => request<Category[]>("GET", `/categories${buildQuery({ type })}`),
  createCategory: (input: CategoryInput) => request<Category>("POST", "/categories", input),
  updateCategory: (id: number, input: Partial<Pick<CategoryInput, "name" | "color">>) =>
    request<Category>("PATCH", `/categories/${id}`, input),
  deleteCategory: (id: number) => request<void>("DELETE", `/categories/${id}`),

  listTransactions: (f: TransactionFilters = {}) =>
    request<TransactionPage>(
      "GET",
      `/transactions${buildQuery({ ...filterParams(f), page: f.page, pageSize: f.pageSize })}`,
    ),
  createTransaction: (input: TransactionInput) => request<Transaction>("POST", "/transactions", input),
  updateTransaction: (id: number, input: Partial<TransactionInput>) =>
    request<Transaction>("PATCH", `/transactions/${id}`, input),
  deleteTransaction: (id: number) => request<void>("DELETE", `/transactions/${id}`),
  async exportTransactionsCsv(f: TransactionFilters = {}): Promise<Blob> {
    const res = await send("GET", `/transactions/export.csv${buildQuery(filterParams(f))}`);
    if (!res.ok) throw await toApiError(res);
    return res.blob();
  },

  listBudgets: (month: string) => request<BudgetWithProgress[]>("GET", `/budgets${buildQuery({ month })}`),
  createBudget: (input: BudgetInput) => request<Budget>("POST", "/budgets", input),
  updateBudget: (id: number, limitCents: number) => request<Budget>("PATCH", `/budgets/${id}`, { limitCents }),
  deleteBudget: (id: number) => request<void>("DELETE", `/budgets/${id}`),

  getSummary: (month: string) => request<Summary>("GET", `/summary${buildQuery({ month })}`),
  getTrend: (end: string, months = 6) =>
    request<TrendPoint[]>("GET", `/summary/trend${buildQuery({ end, months })}`),
};
