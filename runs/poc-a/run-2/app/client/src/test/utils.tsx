import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import App from "../App";
import type { Budget, BudgetWithProgress, Category, Transaction } from "../api/types";

export interface MockResponse {
  status?: number;
  body?: unknown;
  text?: string;
}
export type Handler = (url: URL, init: RequestInit | undefined) => MockResponse | Promise<MockResponse>;

export interface Call {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

/** Installs a fake `fetch` routing "METHOD /api/path" keys to handlers. Records all calls. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push({
      method,
      path: url.pathname,
      search: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const handler = routes[`${method} ${url.pathname}`];
    if (!handler) {
      return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: `No mock for ${method} ${url.pathname}` } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    const res = await handler(url, init);
    const status = res.status ?? 200;
    if (status === 204) return new Response(null, { status });
    if (res.text !== undefined) return new Response(res.text, { status, headers: { "Content-Type": "text/csv" } });
    return new Response(JSON.stringify(res.body ?? {}), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return { calls, fn };
}

export function renderApp(route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}

const stamp = "2026-03-01T00:00:00.000Z";

export function makeCategory(over: Partial<Category> & Pick<Category, "id" | "name" | "type">): Category {
  return { color: "#4f46e5", createdAt: stamp, updatedAt: stamp, ...over };
}

export function makeTransaction(over: Partial<Transaction> & Pick<Transaction, "id">): Transaction {
  return {
    type: "expense",
    amountCents: 1250,
    categoryId: 1,
    date: "2026-03-10",
    description: "Lunch",
    notes: null,
    createdAt: stamp,
    updatedAt: stamp,
    ...over,
  };
}

export function makeBudget(over: Partial<BudgetWithProgress> & Pick<BudgetWithProgress, "id">): BudgetWithProgress {
  const limitCents = over.limitCents ?? 50000;
  const spentCents = over.spentCents ?? 10000;
  const base: Budget = { id: over.id, categoryId: 1, month: "2026-03", limitCents, createdAt: stamp, updatedAt: stamp };
  return {
    ...base,
    categoryName: "Groceries",
    categoryColor: "#22c55e",
    spentCents,
    remainingCents: limitCents - spentCents,
    percentUsed: Math.round((spentCents / limitCents) * 1000) / 10,
    ...over,
  };
}
