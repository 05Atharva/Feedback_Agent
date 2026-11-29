import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../api/client';
import type { BudgetWithProgress, Summary } from '../api/types';
import { currentMonth } from '../lib/dates';
import { renderApp } from '../test/utils';
import DashboardPage from './DashboardPage';

const summary: Summary = {
  month: '2026-03',
  incomeCents: 500000,
  expenseCents: 123450,
  netCents: 376550,
  byCategory: [
    { categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 60000 },
    { categoryId: 2, name: 'Rent', color: '#3b82f6', totalCents: 63450 },
  ],
  budgets: [],
};

const budget = (over: boolean): BudgetWithProgress => ({
  id: 1,
  categoryId: 1,
  month: '2026-03',
  limitCents: 50000,
  spentCents: over ? 62000 : 20000,
  remainingCents: over ? -12000 : 30000,
  percentUsed: over ? 124 : 40,
  categoryName: 'Groceries',
  categoryColor: '#22c55e',
  createdAt: '',
  updatedAt: '',
});

const trend = [{ month: '2026-03', incomeCents: 500000, expenseCents: 123450 }];

describe('DashboardPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders formatted totals, a color legend and an over-budget warning', async () => {
    const summarySpy = vi.spyOn(api, 'summary').mockResolvedValue(summary);
    vi.spyOn(api, 'trend').mockResolvedValue(trend);
    vi.spyOn(api, 'budgets').mockResolvedValue([budget(true)]);
    renderApp(<DashboardPage />);

    expect(await screen.findByTestId('summary-income')).toHaveTextContent('$5,000.00');
    expect(screen.getByTestId('summary-expense')).toHaveTextContent('$1,234.50');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$3,765.50');
    expect(screen.getByTestId('month-select')).toHaveValue(currentMonth());
    expect(summarySpy).toHaveBeenCalledWith(currentMonth());

    const legend = screen.getByRole('list', { name: 'Legend' });
    expect(legend).toHaveTextContent('Groceries');
    expect(legend).toHaveTextContent('$634.50');

    expect(screen.getByRole('progressbar', { name: 'Groceries budget' })).toHaveAttribute('aria-valuetext', expect.stringContaining('over budget'));
    expect(screen.getByText('Over budget by $120.00')).toBeInTheDocument();
    expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
  });

  it('shows a single empty state when there is no data at all', async () => {
    vi.spyOn(api, 'summary').mockResolvedValue({ ...summary, incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [] });
    vi.spyOn(api, 'trend').mockResolvedValue([{ month: '2026-03', incomeCents: 0, expenseCents: 0 }]);
    vi.spyOn(api, 'budgets').mockResolvedValue([]);
    renderApp(<DashboardPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent(/no activity yet/i);
    expect(screen.getByTestId('summary-income')).toHaveTextContent('$0.00');
  });

  it('reloads for the selected month', async () => {
    const summarySpy = vi.spyOn(api, 'summary').mockResolvedValue(summary);
    vi.spyOn(api, 'trend').mockResolvedValue(trend);
    vi.spyOn(api, 'budgets').mockResolvedValue([]);
    renderApp(<DashboardPage />);
    await screen.findByTestId('summary-income');
    await userEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(summarySpy).toHaveBeenCalledTimes(2));
    expect(summarySpy.mock.calls[1]?.[0]).not.toBe(currentMonth());
  });

  it('shows the error with a retry action when loading fails', async () => {
    vi.spyOn(api, 'summary').mockRejectedValue(new Error('Could not reach the server.'));
    vi.spyOn(api, 'trend').mockResolvedValue(trend);
    vi.spyOn(api, 'budgets').mockResolvedValue([]);
    renderApp(<DashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
