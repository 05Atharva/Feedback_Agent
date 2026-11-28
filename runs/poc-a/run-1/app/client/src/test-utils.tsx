import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from './components/Toast';

export interface MockReply {
  status?: number;
  body?: unknown;
}

export type MockHandler = (url: URL, init: RequestInit) => MockReply | undefined;

/** Replaces global fetch with a router function; unknown requests fail the test loudly. */
export function mockFetch(handler: MockHandler) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const reply = handler(url, init);
    if (!reply) {
      return new Response(
        JSON.stringify({ error: { code: 'NOT_FOUND', message: `Unmocked ${init.method ?? 'GET'} ${url.pathname}` } }),
        { status: 404 },
      );
    }
    const status = reply.status ?? 200;
    return new Response(status === 204 || reply.body === undefined ? null : JSON.stringify(reply.body), { status });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function requestedUrls(fn: ReturnType<typeof mockFetch>): URL[] {
  return fn.mock.calls.map((c) => new URL(String(c[0]), 'http://localhost'));
}

export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

export const categories = [
  { id: 1, name: 'Groceries', type: 'expense', color: '#22c55e', createdAt: '', updatedAt: '' },
  { id: 2, name: 'Rent', type: 'expense', color: '#ef4444', createdAt: '', updatedAt: '' },
  { id: 3, name: 'Salary', type: 'income', color: '#3b82f6', createdAt: '', updatedAt: '' },
] as const;

export function makeTx(over: Partial<import('./types').Transaction> = {}): import('./types').Transaction {
  return {
    id: 1,
    type: 'expense',
    amountCents: 1250,
    categoryId: 1,
    date: '2026-03-05',
    description: 'Weekly shop',
    notes: null,
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}
