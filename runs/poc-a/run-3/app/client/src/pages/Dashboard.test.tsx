import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dashboard } from './Dashboard';
import { errorBody, makeCategory, mockApi, renderWithProviders } from '../test/utils';
import { currentMonth } from '../lib/dates';

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: 'Groceries', type: 'expense' }),
  makeCategory({ id: 2, name: 'Rent', type: 'expense', color: '#ef4444' }),
];

const month = currentMonth();

const summary = {
  month,
  incomeCents: 500000,
  expenseCents: 123450,
  netCents: 376550,
  byCategory: [{ categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 60000 }],
  budgets: [
    { budgetId: 1, categoryId: 1, limitCents: 80000, spentCents: 60000, percentUsed: 75 },
    { budgetId: 2, categoryId: 2, limitCents: 50000, spentCents: 65000, percentUsed: 130 },
  ],
};

const trend = Array.from({ length: 6 }, (_, i) => ({ month: `2026-0${i + 1}`, incomeCents: 1000 * i, expenseCents: 500 * i }));

describe('Dashboard', () => {
  it('defaults to the current month and renders formatted summary cards', async () => {
    const fetchMock = mockApi({ 'GET /api/categories': categories, 'GET /api/summary': summary, 'GET /api/summary/trend': trend });
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('summary-income')).toHaveTextContent('$5,000.00');
    expect(screen.getByTestId('summary-expense')).toHaveTextContent('$1,234.50');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$3,765.50');
    expect(screen.getByTestId('month-select')).toHaveValue(month);
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls).toContain(`/api/summary?month=${month}`);
    expect(urls).toContain(`/api/summary/trend?end=${month}&months=6`);
    expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
  });

  it('renders the category legend and flags over-budget items', async () => {
    mockApi({ 'GET /api/categories': categories, 'GET /api/summary': summary, 'GET /api/summary/trend': trend });
    renderWithProviders(<Dashboard />);
    const legend = await screen.findByRole('list', { name: 'Spending by category legend' }, { timeout: 8000 });
    expect(within(legend).getByText('Groceries')).toBeInTheDocument();
    expect(within(legend).getByText('$600.00')).toBeInTheDocument();
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveAttribute('data-over', 'false');
    expect(bars[1]).toHaveAttribute('data-over', 'true');
    expect(screen.getByText('Over budget')).toBeInTheDocument();
  });

  it('shows a negative net sensibly', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/summary': { ...summary, incomeCents: 0, expenseCents: 5000, netCents: -5000 },
      'GET /api/summary/trend': trend,
    });
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('summary-net')).toHaveTextContent('-$50.00');
    expect(screen.getByTestId('summary-net')).toHaveClass('text-rose-700');
  });

  it('shows zeroed cards and a single empty state when there is no data', async () => {
    mockApi({
      'GET /api/categories': [],
      'GET /api/summary': { month, incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
      'GET /api/summary/trend': trend.map((t) => ({ ...t, incomeCents: 0, expenseCents: 0 })),
    });
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('summary-income')).toHaveTextContent('$0.00');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$0.00');
    expect(screen.getAllByTestId('empty-state')).toHaveLength(1);
  });

  it('shows an error with retry when the API fails', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/summary': () => ({ status: 500, body: errorBody('INTERNAL_ERROR', 'Server exploded') }),
      'GET /api/summary/trend': trend,
    });
    renderWithProviders(<Dashboard />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Server exploded'));
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
