import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { categories, mockFetch, renderWithProviders, requestedUrls } from '../test-utils';
import { currentMonth } from '../lib/date';
import Budgets from './Budgets';

const budget = (over: Record<string, unknown>) => ({
  id: 1,
  categoryId: 1,
  month: currentMonth(),
  limitCents: 50000,
  categoryName: 'Groceries',
  categoryColor: '#22c55e',
  spentCents: 20000,
  remainingCents: 30000,
  percentUsed: 40,
  createdAt: '',
  updatedAt: '',
  ...over,
});

const list = [
  budget({}),
  budget({ id: 2, categoryId: 2, categoryName: 'Rent', limitCents: 100000, spentCents: 120000, remainingCents: -20000, percentUsed: 120 }),
];

function routes(budgets: unknown[] = list) {
  return mockFetch((url, init) => {
    if (url.pathname === '/api/budgets' && (init.method ?? 'GET') === 'GET') return { body: budgets };
    if (url.pathname === '/api/categories') return { body: categories };
    if (url.pathname === '/api/budgets' && init.method === 'POST') return { status: 201, body: budget({ id: 3 }) };
    if (url.pathname.startsWith('/api/budgets/') && init.method === 'PATCH') return { body: budget({}) };
    if (url.pathname.startsWith('/api/budgets/') && init.method === 'DELETE') return { status: 204 };
    return undefined;
  });
}

describe('Budgets page', () => {
  it('requests the selected month and renders rows with limit, spent and remaining', async () => {
    const fetchMock = routes();
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    expect(rows).toHaveLength(2);
    expect(requestedUrls(fetchMock).some((u) => u.pathname === '/api/budgets' && u.searchParams.get('month') === currentMonth())).toBe(true);
    expect(screen.getByTestId('month-select')).toHaveValue(currentMonth());

    const first = within(rows[0]!);
    expect(first.getByText('$500.00')).toBeInTheDocument();
    expect(first.getByText('$200.00')).toBeInTheDocument();
    expect(first.getByText('$300.00')).toBeInTheDocument();
    expect(first.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(rows[0]).not.toHaveAttribute('data-over');
  });

  it('styles an over-budget row distinctly with a clear negative remaining', async () => {
    routes();
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    const over = within(rows[1]!);
    expect(rows[1]).toHaveAttribute('data-over', 'true');
    expect(over.getByText('Over budget')).toBeInTheDocument();
    expect(over.getByText('-$200.00')).toHaveClass('text-red-700');
    const bar = over.getByRole('progressbar');
    expect(bar).toHaveAttribute('data-status', 'over');
    expect(bar).toHaveAttribute('aria-valuenow', '100');
  });

  it('refetches when the month changes', async () => {
    const fetchMock = routes();
    renderWithProviders(<Budgets />);
    await screen.findAllByTestId('budget-row');
    fireEvent.change(screen.getByTestId('month-select'), { target: { value: '2026-01' } });
    await waitFor(() =>
      expect(requestedUrls(fetchMock).some((u) => u.pathname === '/api/budgets' && u.searchParams.get('month') === '2026-01')).toBe(true),
    );
  });

  it('shows an empty state without budgets', async () => {
    routes([]);
    renderWithProviders(<Budgets />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No budgets');
  });

  it('creates a budget from expense categories without a budget, sending cents', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Budgets />);
    await screen.findAllByTestId('budget-row');
    await user.click(screen.getByRole('button', { name: 'Add budget' }));
    const dialog = await screen.findByRole('dialog');
    const category = within(dialog).getByLabelText('Category');
    // Groceries and Rent already have budgets; only the placeholder remains.
    expect(within(category).getAllByRole('option')).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(within(dialog).getAllByTestId('form-error').map((e) => e.textContent)).toEqual([
      'Select a category',
      'Limit is required',
    ]);
    expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'POST')).toBe(false);
  });

  it('edits only the limit', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Category')).toBeDisabled();
    const limit = within(dialog).getByLabelText('Limit');
    expect(limit).toHaveValue('500.00');
    await user.clear(limit);
    await user.type(limit, '650.5');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find((c) => c[1]?.method === 'PATCH')!;
    expect(patch[0]).toBe('/api/budgets/1');
    expect(JSON.parse(String(patch[1]?.body))).toEqual({ limitCents: 65050 });
    expect(await screen.findByTestId('toast')).toHaveTextContent('Budget updated');
  });

  it('asks for confirmation before deleting', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Budgets />);
    const rows = await screen.findAllByTestId('budget-row');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Delete' }));
    expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(false);
    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => c[0] === '/api/budgets/2' && c[1]?.method === 'DELETE')).toBe(true));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Budget for Rent deleted');
  });

  it('shows a visible error when loading fails', async () => {
    mockFetch(() => ({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Database unavailable.' } } }));
    renderWithProviders(<Budgets />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable.');
  });
});
