import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Budgets } from './Budgets';
import { errorBody, makeBudget, makeCategory, mockApi, renderWithProviders } from '../test/utils';

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: 'Groceries', type: 'expense' }),
  makeCategory({ id: 2, name: 'Rent', type: 'expense' }),
  makeCategory({ id: 3, name: 'Salary', type: 'income' }),
];

const budgets = [
  makeBudget({ id: 1, categoryId: 1, categoryName: 'Groceries', limitCents: 10000, spentCents: 5000, remainingCents: 5000, percentUsed: 50 }),
  makeBudget({ id: 2, categoryId: 2, categoryName: 'Rent', limitCents: 80000, spentCents: 95000, remainingCents: -15000, percentUsed: 118.8 }),
];

describe('Budgets page', () => {
  it('renders limit, spent, remaining and progress for each budget', async () => {
    mockApi({ 'GET /api/categories': categories, 'GET /api/budgets': budgets });
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('$100.00')).toBeInTheDocument();
    expect(within(rows[0]!).getAllByText('$50.00')).toHaveLength(2);
    expect(within(rows[0]!).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByTestId('month-select')).toHaveAttribute('type', 'month');
  });

  it('styles over-budget rows distinctly', async () => {
    mockApi({ 'GET /api/categories': categories, 'GET /api/budgets': budgets });
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    expect(rows[0]).toHaveAttribute('data-over', 'false');
    expect(rows[1]).toHaveAttribute('data-over', 'true');
    expect(within(rows[1]!).getByText('Over budget')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Over by')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('$150.00')).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('progressbar')).toHaveAttribute('data-over', 'true');
    expect(within(rows[0]!).queryByText('Over budget')).not.toBeInTheDocument();
  });

  it('requests the selected month', async () => {
    const fetchMock = mockApi({ 'GET /api/categories': categories, 'GET /api/budgets': [] });
    renderWithProviders(<Budgets />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('month-select'), { target: { value: '2025-12' } });
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]) === '/api/budgets?month=2025-12')).toBe(true));
  });

  it('creates a budget with an expense category only', async () => {
    let body: unknown;
    mockApi({
      'GET /api/categories': categories,
      'GET /api/budgets': budgets,
      'POST /api/budgets': (_u: URL, init: RequestInit | undefined) => {
        body = JSON.parse(String(init?.body));
        return { status: 201, body: {} };
      },
    });
    renderWithProviders(<Budgets />);
    await screen.findAllByTestId('budget-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add budget' }));
    const category = screen.getByLabelText('Category');
    expect(within(category).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a category', 'Groceries', 'Rent']);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByTestId('form-error').map((e) => e.textContent)).toEqual(['Category is required', 'Limit is required']);
    await userEvent.selectOptions(category, 'Rent');
    await userEvent.type(screen.getByLabelText('Limit'), '250.75');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Budget added');
    expect(body).toMatchObject({ categoryId: 2, limitCents: 25075 });
  });

  it('shows a duplicate-budget conflict from the server', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/budgets': budgets,
      'POST /api/budgets': () => ({ status: 409, body: errorBody('CONFLICT', 'A budget for this category and month already exists') }),
    });
    renderWithProviders(<Budgets />);
    await screen.findAllByTestId('budget-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add budget' }));
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await userEvent.type(screen.getByLabelText('Limit'), '10');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('A budget for this category and month already exists');
    expect(screen.getByTestId('form-error')).toHaveTextContent('A budget for this category and month already exists');
  });

  it('edits only the limit and deletes after confirmation', async () => {
    let patch: unknown;
    const removed = vi.fn();
    mockApi({
      'GET /api/categories': categories,
      'GET /api/budgets': budgets,
      'PATCH /api/budgets/1': (_u: URL, init: RequestInit | undefined) => {
        patch = JSON.parse(String(init?.body));
        return { body: {} };
      },
      'DELETE /api/budgets/2': () => {
        removed();
        return { status: 204 };
      },
    });
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Category')).toBeDisabled();
    const limit = screen.getByLabelText('Limit');
    expect(limit).toHaveValue('100.00');
    await userEvent.clear(limit);
    await userEvent.type(limit, '120');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Budget updated');
    expect(patch).toEqual({ limitCents: 12000 });

    const again = await screen.findAllByTestId('budget-row');
    await userEvent.click(within(again[1]!).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(removed).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Budget deleted')).toBeInTheDocument();
  });
});
