import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../api/client';
import type { BudgetWithProgress } from '../api/types';
import { currentMonth } from '../lib/dates';
import { CATEGORIES, renderApp } from '../test/utils';
import BudgetsPage from './BudgetsPage';

const budget: BudgetWithProgress = {
  id: 4,
  categoryId: 1,
  month: currentMonth(),
  limitCents: 20000,
  spentCents: 25000,
  remainingCents: -5000,
  percentUsed: 125,
  categoryName: 'Groceries',
  categoryColor: '#22c55e',
  createdAt: '',
  updatedAt: '',
};

describe('BudgetsPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES.filter((c) => c.type === 'expense'));
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows limit, spent, remaining and flags over-budget rows', async () => {
    vi.spyOn(api, 'budgets').mockResolvedValue([budget]);
    renderApp(<BudgetsPage />);
    const row = await screen.findByTestId('budget-row');
    expect(row).toHaveTextContent('$200.00');
    expect(row).toHaveTextContent('$250.00');
    expect(row).toHaveTextContent('-$50.00');
    expect(within(row).getByText('Over budget')).toBeInTheDocument();
    expect(screen.getByTestId('month-select')).toHaveValue(currentMonth());
  });

  it('only offers expense categories without an existing budget and creates for the selected month', async () => {
    vi.spyOn(api, 'budgets').mockResolvedValue([budget]);
    const create = vi.spyOn(api, 'createBudget').mockResolvedValue({});
    renderApp(<BudgetsPage />);
    await screen.findByTestId('budget-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add budget' }));
    const category = screen.getByLabelText('Category');
    expect(within(category).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a category', 'Rent']);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByTestId('form-error')).toHaveLength(2);

    await userEvent.selectOptions(category, 'Rent');
    await userEvent.type(screen.getByLabelText('Limit'), '900.5');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ categoryId: 2, month: currentMonth(), limitCents: 90050 }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Budget added');
  });

  it('edits only the limit', async () => {
    vi.spyOn(api, 'budgets').mockResolvedValue([budget]);
    const update = vi.spyOn(api, 'updateBudget').mockResolvedValue({});
    renderApp(<BudgetsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Category')).toBeDisabled();
    expect(screen.getByLabelText('Limit')).toHaveValue('200.00');
    await userEvent.clear(screen.getByLabelText('Limit'));
    await userEvent.type(screen.getByLabelText('Limit'), '300');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(4, { limitCents: 30000 }));
  });

  it('shows an empty state without budgets', async () => {
    vi.spyOn(api, 'budgets').mockResolvedValue([]);
    renderApp(<BudgetsPage />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
  });
});
