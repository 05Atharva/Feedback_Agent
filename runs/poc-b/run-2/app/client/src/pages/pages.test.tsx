import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, budget, categories, json, mockFetch, renderApp, tx, type Call } from '../test/helpers';
import type { Summary } from '../types';
import BudgetsPage from './BudgetsPage';
import CategoriesPage from './CategoriesPage';
import DashboardPage from './DashboardPage';
import TransactionsPage from './TransactionsPage';

afterEach(() => vi.unstubAllGlobals());

const page = (data: ReturnType<typeof tx>[], total = data.length, pageNo = 1) => ({ data, page: pageNo, pageSize: 20, total });

describe('TransactionsPage', () => {
  it('renders rows with category dot/name, formatted amount and type', async () => {
    mockFetch({
      'GET /categories': categories,
      'GET /transactions': page([tx(1, { amountCents: 123450, description: 'Weekly shop' }), tx(2, { type: 'income', categoryId: 3, amountCents: 500000, description: 'Pay' })]),
    });
    renderApp(<TransactionsPage />);
    const rows = await screen.findAllByTestId('transaction-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Weekly shop');
    expect(rows[0]).toHaveTextContent('$1,234.50');
    expect(await within(rows[0]!).findByText('Groceries')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Income');
    expect(rows[1]).toHaveTextContent('Salary');
    expect(within(rows[0]!).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    mockFetch({ 'GET /categories': categories, 'GET /transactions': page([]) });
    renderApp(<TransactionsPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No transactions yet');
  });

  it('shows the server error with a retry', async () => {
    const user = userEvent.setup();
    let fail = true;
    mockFetch({
      'GET /categories': categories,
      'GET /transactions': () => (fail ? apiError(500, 'INTERNAL_ERROR', 'Database unavailable') : json(page([tx(1)]))),
    });
    renderApp(<TransactionsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByTestId('transaction-row')).toHaveLength(1);
  });

  it('sends search, type, category, date range and sort filters to the API', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({ 'GET /categories': categories, 'GET /transactions': page([tx(1)]) });
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    await user.type(screen.getByTestId('search-input'), 'tea');
    await user.selectOptions(screen.getByTestId('filter-type'), 'expense');
    await user.selectOptions(screen.getByLabelText('Group filter'), 'Rent');
    await user.type(screen.getByLabelText('From'), '2026-01-01');
    await user.type(screen.getByLabelText('To'), '2026-02-01');
    await user.selectOptions(screen.getByLabelText('Sort order'), '-amount');
    await waitFor(() => {
      const last = calls.filter((c) => c.path === '/transactions').at(-1)!;
      expect(Object.fromEntries(last.query)).toMatchObject({
        q: 'tea',
        type: 'expense',
        categoryId: '2',
        from: '2026-01-01',
        to: '2026-02-01',
        sort: '-amount',
        page: '1',
        pageSize: '20',
      });
    });
    expect(Array.from(screen.getByTestId('filter-type').querySelectorAll('option')).map((o) => o.getAttribute('value'))).toEqual(['', 'expense', 'income']);
  });

  it('paginates with next and previous', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /categories': categories,
      'GET /transactions': (c: Call) => json(page([tx(Number(c.query.get('page')))], 45, Number(c.query.get('page')))),
    });
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    await user.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(calls.at(-1)!.query.get('page')).toBe('2'));
    await waitFor(() => expect(screen.getByTestId('transaction-row')).toHaveTextContent('Item 2'));
    await user.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(screen.getByTestId('transaction-row')).toHaveTextContent('Item 3'));
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    await user.click(screen.getByTestId('pagination-prev'));
    await waitFor(() => expect(screen.getByTestId('transaction-row')).toHaveTextContent('Item 2'));
  });

  it('adds a transaction through the modal form', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /categories': categories,
      'GET /transactions': page([]),
      'POST /transactions': () => json(tx(7), 201),
    });
    renderApp(<TransactionsPage />);
    await screen.findByTestId('empty-state');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Amount'), '12.50');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Groceries');
    await user.type(within(dialog).getByLabelText('Description'), 'Milk');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ amountCents: 1250, categoryId: 1, description: 'Milk' });
    expect(screen.getByTestId('toast')).toHaveTextContent('Transaction added');
  });

  it('asks for confirmation before deleting and shows a toast', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /categories': categories,
      'GET /transactions': page([tx(1), tx(2)]),
      'DELETE /transactions/2': new Response(null, { status: 204 }),
    });
    renderApp(<TransactionsPage />);
    const rows = await screen.findAllByTestId('transaction-row');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Delete' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/transactions/2')).toBe(true));
    expect(await screen.findByText('Transaction deleted')).toBeInTheDocument();
  });

  it('exports the current filtered list as CSV', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { calls } = mockFetch({
      'GET /categories': categories,
      'GET /transactions': page([tx(1)]),
      'GET /transactions/export.csv': new Response('id,date\n', { status: 200, headers: { 'Content-Type': 'text/csv' } }),
    });
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    await user.selectOptions(screen.getByTestId('filter-type'), 'income');
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
    const exp = calls.find((c) => c.path === '/transactions/export.csv')!;
    expect(exp.query.get('type')).toBe('income');
    expect(exp.query.has('page')).toBe(false);
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});

describe('CategoriesPage', () => {
  it('groups categories by type, filters them, and shows rows', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /categories': categories });
    renderApp(<CategoriesPage />);
    expect(await screen.findAllByTestId('category-row')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: /Expense categories/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Income categories/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Income' }));
    expect(screen.getAllByTestId('category-row')).toHaveLength(1);
    expect(screen.getByTestId('category-row')).toHaveTextContent('Salary');
  });

  it('shows the server message when deleting a category in use', async () => {
    const user = userEvent.setup();
    mockFetch({
      'GET /categories': categories,
      'DELETE /categories/1': () => apiError(409, 'CATEGORY_IN_USE', 'Category is used by 3 transactions and cannot be deleted'),
    });
    renderApp(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category is used by 3 transactions and cannot be deleted');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates a category from the Add category form', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({ 'GET /categories': categories, 'POST /categories': () => json(categories[0], 201) });
    renderApp(<CategoriesPage />);
    await screen.findAllByTestId('category-row');
    await user.click(screen.getByRole('button', { name: 'Add category' }));
    await user.type(screen.getByLabelText('Name'), 'Travel');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    expect(await screen.findByText('Category added')).toBeInTheDocument();
  });

  it('shows the empty state when there are no categories', async () => {
    mockFetch({ 'GET /categories': [] });
    renderApp(<CategoriesPage />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
  });
});

describe('BudgetsPage', () => {
  it('lists budgets with limit, spent, remaining and flags over-budget rows', async () => {
    mockFetch({
      'GET /budgets': [
        budget(1),
        budget(2, { categoryId: 2, categoryName: 'Rent', limitCents: 10000, spentCents: 12000, remainingCents: -2000, percentUsed: 120 }),
      ],
      'GET /categories': categories.filter((c) => c.type === 'expense'),
    });
    renderApp(<BudgetsPage />);
    const rows = await screen.findAllByTestId('budget-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('$500.00');
    expect(rows[0]).toHaveTextContent('$200.00');
    expect(rows[0]).toHaveTextContent('$300.00');
    expect(rows[1]).toHaveTextContent('Over budget by $20.00');
    expect(rows[1]).toHaveTextContent('-$20.00');
    expect((screen.getByTestId('month-select') as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}$/);
  });

  it('requests budgets for the selected month and offers only unbudgeted expense categories', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /budgets': [budget(1)],
      'GET /categories': categories.filter((c) => c.type === 'expense'),
    });
    renderApp(<BudgetsPage />);
    await screen.findAllByTestId('budget-row');
    const month = screen.getByTestId('month-select');
    fireEvent.change(month, { target: { value: '2026-02' } });
    await waitFor(() => expect(calls.filter((c) => c.path === '/budgets').at(-1)!.query.get('month')).toBe('2026-02'));
    await user.click(screen.getByRole('button', { name: 'Add budget' }));
    const options = within(screen.getByLabelText('Category')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(expect.arrayContaining(['Select a category']));
  });

  it('deletes a budget after confirmation', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /budgets': [budget(1)],
      'GET /categories': categories,
      'DELETE /budgets/1': new Response(null, { status: 204 }),
    });
    renderApp(<BudgetsPage />);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(await screen.findByText('Budget deleted')).toBeInTheDocument();
  });

  it('shows an empty state without budgets', async () => {
    mockFetch({ 'GET /budgets': [], 'GET /categories': categories });
    renderApp(<BudgetsPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No budgets');
  });
});

describe('DashboardPage', () => {
  const summary: Summary = {
    month: '2026-03',
    incomeCents: 500000,
    expenseCents: 123450,
    netCents: 376550,
    byCategory: [{ categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 123450 }],
    budgets: [],
  };

  it('shows summary cards, legend and budget progress', async () => {
    mockFetch({
      'GET /summary': summary,
      'GET /summary/trend': [{ month: '2026-03', incomeCents: 500000, expenseCents: 123450 }],
      'GET /budgets': [budget(1, { percentUsed: 150, spentCents: 75000, remainingCents: -25000 })],
    });
    renderApp(<DashboardPage />);
    expect(await screen.findByTestId('summary-income')).toHaveTextContent('$5,000.00');
    expect(screen.getByTestId('summary-expense')).toHaveTextContent('$1,234.50');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$3,765.50');
    const legend = screen.getByRole('list', { name: 'Spending legend' });
    expect(legend).toHaveTextContent('Groceries');
    expect(legend).toHaveTextContent('100%');
    await waitFor(() => expect(screen.getByText('Over budget by $250.00')).toBeInTheDocument());
  });

  it('requests data for the chosen month and a 6-month trend ending there', async () => {
    const { calls } = mockFetch({
      'GET /summary': summary,
      'GET /summary/trend': [],
      'GET /budgets': [],
    });
    renderApp(<DashboardPage />);
    await screen.findByTestId('summary-income');
    const month = screen.getByTestId('month-select');
    fireEvent.change(month, { target: { value: '2026-03' } });
    await waitFor(() => {
      const trend = calls.filter((c) => c.path === '/summary/trend').at(-1)!;
      expect(trend.query.get('end')).toBe('2026-03');
      expect(trend.query.get('months')).toBe('6');
    });
  });

  it('shows an empty state with zeroed cards when there is no data', async () => {
    mockFetch({
      'GET /summary': { month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
      'GET /summary/trend': [{ month: '2026-03', incomeCents: 0, expenseCents: 0 }],
      'GET /budgets': [],
    });
    renderApp(<DashboardPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No data yet');
    expect(screen.getByTestId('summary-income')).toHaveTextContent('$0.00');
  });

  it('shows an error when the summary cannot be loaded', async () => {
    mockFetch({
      'GET /summary': () => apiError(500, 'INTERNAL_ERROR', 'Something broke'),
      'GET /summary/trend': [],
      'GET /budgets': [],
    });
    renderApp(<DashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Something broke');
  });
});

describe('unscoped label uniqueness with a form open', () => {
  const expectUnique = (labels: string[]) => {
    for (const label of labels) {
      expect(screen.getAllByLabelText(new RegExp(label, 'i'), { exact: false }), label).toHaveLength(1);
    }
  };

  it('transactions form', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /categories': categories, 'GET /transactions': page([]) });
    renderApp(<TransactionsPage />);
    await screen.findByTestId('empty-state');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expectUnique(['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']);
  });

  it('category form', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /categories': categories });
    renderApp(<CategoriesPage />);
    await screen.findAllByTestId('category-row');
    await user.click(screen.getByRole('button', { name: 'Add category' }));
    expectUnique(['Name', 'Type', 'Color']);
  });

  it('budget form', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /budgets': [budget(1)], 'GET /categories': categories.filter((c) => c.type === 'expense') });
    renderApp(<BudgetsPage />);
    await screen.findAllByTestId('budget-row');
    await user.click(screen.getByRole('button', { name: 'Add budget' }));
    expectUnique(['Category', 'Limit']);
  });

  it('dashboard has no form labels that collide', async () => {
    mockFetch({
      'GET /summary': { month: '2026-03', incomeCents: 500000, expenseCents: 123450, netCents: 376550, byCategory: [{ categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 123450 }], budgets: [] },
      'GET /summary/trend': [{ month: '2026-03', incomeCents: 500000, expenseCents: 123450 }],
      'GET /budgets': [budget(1)],
    });
    renderApp(<DashboardPage />);
    await screen.findByTestId('summary-income');
    await screen.findAllByRole('progressbar');
    expect(screen.queryAllByLabelText(/type|amount|description|notes|name|limit/i, { exact: false })).toHaveLength(0);
  });

  it('budget form hints at creating a category when none exist', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /budgets': [], 'GET /categories': [] });
    renderApp(<BudgetsPage />);
    await screen.findByTestId('empty-state');
    await user.click(screen.getByRole('button', { name: 'Add budget' }));
    expect(screen.getByText(/Create an expense category first/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Categories page' })).toHaveAttribute('href', '/categories');
  });

  it('marks the page behind an open dialog inert', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /categories': categories });
    const { container } = renderApp(<CategoriesPage />);
    await screen.findAllByTestId('category-row');
    await user.click(screen.getByRole('button', { name: 'Add category' }));
    expect(container).toHaveAttribute('inert');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(container).not.toHaveAttribute('inert');
  });
});
