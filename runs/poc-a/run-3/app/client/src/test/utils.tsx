import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { Budget, BudgetWithProgress, Category, Transaction } from '../api/types';

export type Handler = (url: URL, init: RequestInit | undefined) => { status?: number; body?: unknown } | Promise<{ status?: number; body?: unknown }>;

/** Replaces global fetch with a router keyed by "METHOD /path". Returns the mock for assertions. */
export function mockApi(routes: Record<string, Handler | unknown>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const key = `${init?.method ?? 'GET'} ${url.pathname}`;
    const route = routes[key];
    if (route === undefined) {
      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: `No mock for ${key}` } }), { status: 404 });
    }
    const out = typeof route === 'function' ? await (route as Handler)(url, init) : { body: route };
    const status = out.status ?? 200;
    if (status === 204) return new Response(null, { status });
    return new Response(JSON.stringify(out.body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

const ts = '2026-01-01T00:00:00.000Z';

export function makeCategory(over: Partial<Category> & Pick<Category, 'id' | 'name' | 'type'>): Category {
  return { color: '#22c55e', createdAt: ts, updatedAt: ts, ...over };
}

export function makeTransaction(over: Partial<Transaction> & Pick<Transaction, 'id'>): Transaction {
  return {
    type: 'expense',
    amountCents: 1250,
    categoryId: 1,
    date: '2026-03-07',
    description: 'Coffee',
    notes: null,
    createdAt: ts,
    updatedAt: ts,
    ...over,
  };
}

export function makeBudget(over: Partial<BudgetWithProgress> & Pick<BudgetWithProgress, 'id'>): BudgetWithProgress {
  const base: Budget = { id: over.id, categoryId: 1, month: '2026-03', limitCents: 10000, createdAt: ts, updatedAt: ts };
  return { ...base, categoryName: 'Groceries', categoryColor: '#22c55e', spentCents: 5000, remainingCents: 5000, percentUsed: 50, ...over };
}

export function errorBody(code: string, message: string, details?: { field: string; message: string }[]) {
  return { error: { code, message, ...(details ? { details } : {}) } };
}
