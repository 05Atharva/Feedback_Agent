import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../components/Toast';
import type { Category } from '../api/types';

export type Handler = (req: { url: URL; method: string; body: unknown }) => { status?: number; body?: unknown };

export function json(body: unknown, status = 200): Response {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Installs a fetch mock. Keys look like "GET /api/categories" (path without query). */
export function mockApi(routes: Record<string, Handler | unknown>) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url: url.pathname + url.search, body });
    const route = routes[`${method} ${url.pathname}`];
    if (route === undefined) return json({ error: { code: 'NOT_FOUND', message: 'No route' } }, 404);
    if (typeof route === 'function') {
      const r = (route as Handler)({ url, method, body });
      return json(r.body, r.status ?? 200);
    }
    return json(route);
  });
  vi.stubGlobal('fetch', fn);
  return { fn, calls };
}

export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

export const categories: Category[] = [
  { id: 1, name: 'Groceries', type: 'expense', color: '#22c55e', createdAt: '', updatedAt: '' },
  { id: 2, name: 'Rent', type: 'expense', color: '#ef4444', createdAt: '', updatedAt: '' },
  { id: 3, name: 'Salary', type: 'income', color: '#3b82f6', createdAt: '', updatedAt: '' },
];
