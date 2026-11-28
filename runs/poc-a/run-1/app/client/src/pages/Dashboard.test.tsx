import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { currentMonth } from '../lib/date';
import { categories, mockFetch, renderWithProviders, requestedUrls } from '../test-utils';
import Dashboard from './Dashboard';

const month = currentMonth();

const summary = {
  month,
  incomeCents: 500000,
  expenseCents: 123450,
  netCents: 376550,
  byCategory: [
    { categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 80000 },
    { categoryId: 2, name: 'Rent', color: '#ef4444', totalCents: 43450 },
  ],
  budgets: [
    { budgetId: 1, categoryId: 1, limitCents: 100000, spentCents: 80000, percentUsed: 80 },
    { budgetId: 2, categoryId: 2, limitCents: 40000, spentCents: 43450, percentUsed: 108.6 },
  ],
};

const emptySummary = { month, incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] };

function routes(s: unknown, trend: unknown = [{ month, incomeCents: 500000, expenseCents: 123450 }]) {
  return mockFetch((url) => {
    if (url.pathname === '/api/summary/trend') return { body: trend };
    if (url.pathname === '/api/summary') return { body: s };
    if (url.pathname === '/api/categories') return { body: categories };
    return undefined;
  });
}

describe('Dashboard', () => {
  it('renders formatted summary cards for the current month', async () => {
    const fetchMock = routes(summary);
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('summary-income')).toHaveTextContent('$5,000.00');
    expect(screen.getByTestId('summary-expense')).toHaveTextContent('$1,234.50');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$3,765.50');
    expect(screen.getByTestId('month-select')).toHaveValue(month);

    const urls = requestedUrls(fetchMock);
    expect(urls.find((u) => u.pathname === '/api/summary')?.searchParams.get('month')).toBe(month);
    const trend = urls.find((u) => u.pathname === '/api/summary/trend')!;
    expect(trend.searchParams.get('end')).toBe(month);
    expect(trend.searchParams.get('months')).toBe('6');
    expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
  });

  it('lists the category legend and flags over-budget items', async () => {
    routes(summary);
    renderWithProviders(<Dashboard />);
    const legend = await screen.findByRole('list', { name: 'Spending breakdown' });
    expect(within(legend).getByText('Groceries')).toBeInTheDocument();
    expect(within(legend).getByText('$434.50')).toBeInTheDocument();

    expect(screen.getByText('Over budget')).toBeInTheDocument();
    const bars = screen.getAllByRole('progressbar');
    expect(bars.map((b) => b.getAttribute('data-status'))).toEqual(['warn', 'over']);
    expect(screen.getByText('$34.50 over (108.6%)')).toBeInTheDocument();
  });

  it('shows a negative net clearly', async () => {
    routes({ ...summary, incomeCents: 0, expenseCents: 5000, netCents: -5000 });
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('summary-net')).toHaveTextContent('-$50.00');
  });

  it('shows the empty state when the month has no data', async () => {
    routes(emptySummary, [{ month, incomeCents: 0, expenseCents: 0 }]);
    renderWithProviders(<Dashboard />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No activity');
    expect(screen.getByTestId('summary-income')).toHaveTextContent('$0.00');
  });

  it('refetches the summary and trend when the month changes', async () => {
    const fetchMock = routes(summary);
    renderWithProviders(<Dashboard />);
    await screen.findByTestId('summary-income');
    fireEvent.change(screen.getByTestId('month-select'), { target: { value: '2025-11' } });
    await waitFor(() => {
      const urls = requestedUrls(fetchMock);
      expect(urls.some((u) => u.pathname === '/api/summary' && u.searchParams.get('month') === '2025-11')).toBe(true);
      expect(urls.some((u) => u.pathname === '/api/summary/trend' && u.searchParams.get('end') === '2025-11')).toBe(true);
    });
  });

  it('shows a readable error with a retry when loading fails', async () => {
    mockFetch(() => ({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Please try again later.' } } }));
    renderWithProviders(<Dashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Please try again later.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
