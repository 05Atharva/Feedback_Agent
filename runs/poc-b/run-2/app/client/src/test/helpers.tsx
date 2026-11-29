import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { BudgetWithProgress, Category, Transaction } from '../types';

export function renderApp(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

export function json(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export function apiError(status: number, code: string, message: string, details?: { field: string; message: string }[]): Response {
  return json({ error: { code, message, details } }, status);
}

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}

type Handler = (call: Call) => Response | Promise<Response>;

/** Stubs global fetch; routes are keyed "METHOD /path" (path without /api). */
export function mockFetch(routes: Record<string, Handler | Response | unknown>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const call: Call = {
      method: init?.method ?? 'GET',
      path: url.pathname.replace(/^\/api/, ''),
      query: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const handler = routes[`${call.method} ${call.path}`];
    if (handler === undefined) return json({ error: { code: 'NOT_FOUND', message: `No mock for ${call.method} ${call.path}` } }, 404);
    if (typeof handler === 'function') return (handler as Handler)(call);
    if (handler instanceof Response) return handler.clone();
    return json(handler);
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

export const stamp = { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

export const categories: Category[] = [
  { id: 1, name: 'Groceries', type: 'expense', color: '#22c55e', ...stamp },
  { id: 2, name: 'Rent', type: 'expense', color: '#3b82f6', ...stamp },
  { id: 3, name: 'Salary', type: 'income', color: '#f59e0b', ...stamp },
];

export function tx(id: number, over: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'expense',
    amountCents: 1250,
    categoryId: 1,
    date: '2026-03-05',
    description: `Item ${id}`,
    notes: null,
    ...stamp,
    ...over,
  };
}

export function budget(id: number, over: Partial<BudgetWithProgress> = {}): BudgetWithProgress {
  return {
    id,
    categoryId: 1,
    month: '2026-03',
    limitCents: 50000,
    categoryName: 'Groceries',
    categoryColor: '#22c55e',
    spentCents: 20000,
    remainingCents: 30000,
    percentUsed: 40,
    ...stamp,
    ...over,
  };
}
