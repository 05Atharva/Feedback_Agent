import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../components/Toast';
import type { Category } from '../api/types';

export function renderApp(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

export const cat = (id: number, name: string, type: 'expense' | 'income', color = '#22c55e'): Category => ({
  id,
  name,
  type,
  color,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

export const CATEGORIES: Category[] = [
  cat(1, 'Groceries', 'expense', '#22c55e'),
  cat(2, 'Rent', 'expense', '#3b82f6'),
  cat(3, 'Salary', 'income', '#f59e0b'),
];
