import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BudgetsPage } from './BudgetsPage';
import { CategoriesPage } from './CategoriesPage';
import { DashboardPage } from './DashboardPage';
import { TransactionsPage } from './TransactionsPage';
import type { BudgetWithProgress, Transaction } from '../api/types';
import { categories, mockApi, renderWithProviders } from '../test/helpers';

afterEach(() => vi.unstubAllGlobals());

const summary = {
  month: '2026-03',
  incomeCents: 500000,
  expenseCents: 123450,
  netCents: 376550,
  byCategory: [{ categoryId: 1, name: 'Groceries', color: '#22c55e', totalCents: 60000 }],
  budgets: [{ budgetId: 1, categoryId: 1, limitCents: 80000, spentCents: 60000, percentUsed: 75 }],
};

const budget = (over: Partial<BudgetWithProgress> = {}): BudgetWithProgress => ({
  id: 1,
  categoryId: 1,
  month: '2026-03',
  limitCents: 80000,
  createdAt: '',
  updatedAt: '',
  categoryName: 'Groceries',
  categoryColor: '#22c55e',
  spentCents: 60000,
  remainingCents: 20000,
  percentUsed: 75,
  ...over,
});

const tx = (id: number, over: Partial<Transaction> = {}): Transaction => ({
  id,
  type: 'expense',
  amountCents: 1250,
  categoryId: 1,
  date: '2026-03-07',
  description: `Item ${id}`,
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('DashboardPage', () => {
  it('renders summary values formatted as currency and budget progress', async () => {
    mockApi({
      'GET /api/summary': summary,
      'GET /api/summary/trend': [{ month: '2026-03', incomeCents: 500000, expenseCents: 123450 }],
      'GET /api/budgets': [budget({ spentCents: 90000, remainingCents: -10000, percentUsed: 112.5 })],
    });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByTestId('summary-income')).toHaveTextContent('$5,000.00');
    expect(screen.getByTestId('summary-expense')).toHaveTextContent('$1,234.50');
    expect(screen.getByTestId('summary-net')).toHaveTextContent('$3,765.50');
    expect((screen.getByTestId('month-select') as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}$/);
    expect(await screen.findByText('Over budget by $100.00')).toBeInTheDocument();
    expect(screen.getAllByText('Groceries').length).toBeGreaterThan(0);
  });

  it('shows a helpful empty state when there is no data', async () => {
    mockApi({
      'GET /api/summary': { month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
      'GET /api/summary/trend': [{ month: '2026-03', incomeCents: 0, expenseCents: 0 }],
      'GET /api/budgets': [],
    });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('summary-income')).toHaveTextContent('$0.00');
  });

  it('shows an error with retry when the API fails', async () => {
    mockApi({
      'GET /api/summary': () => ({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Server exploded' } } }),
      'GET /api/summary/trend': [],
      'GET /api/budgets': [],
    });
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server exploded');
  });

  it('reloads when the month changes', async () => {
    const { calls } = mockApi({ 'GET /api/summary': summary, 'GET /api/summary/trend': [], 'GET /api/budgets': [] });
    renderWithProviders(<DashboardPage />);
    await screen.findByTestId('summary-income');
    await userEvent.click(screen.getByRole('button', { name: /^Previous month/ }));
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/api/summary?')).length).toBe(2));
  });
});

describe('CategoriesPage', () => {
  const setup = (extra: Record<string, unknown> = {}) =>
    mockApi({ 'GET /api/categories': categories, ...extra });

  it('groups categories by type with rows', async () => {
    setup();
    renderWithProviders(<CategoriesPage />);
    expect(await screen.findAllByTestId('category-row')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Expense categories' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Income categories' })).toBeInTheDocument();
  });

  it('shows the server message in a toast when deleting a category in use', async () => {
    setup({
      'DELETE /api/categories/1': () => ({
        status: 409,
        body: { error: { code: 'CATEGORY_IN_USE', message: 'Category is used by 3 transactions' } },
      }),
    });
    renderWithProviders(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[0] as HTMLElement).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category is used by 3 transactions');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables the type field when editing', async () => {
    setup();
    renderWithProviders(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[0] as HTMLElement).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Type')).toBeDisabled();
    expect(screen.getByLabelText('Name')).toHaveValue('Groceries');
  });

  it('validates and creates a category', async () => {
    const { calls } = setup({ 'POST /api/categories': () => ({ status: 201, body: { id: 9 } }) });
    renderWithProviders(<CategoriesPage />);
    await screen.findAllByTestId('category-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name is required');
    await userEvent.type(screen.getByLabelText('Name'), 'Pets');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ name: 'Pets', type: 'expense' }));
    expect(await screen.findByText('Category added')).toBeInTheDocument();
  });
});

describe('BudgetsPage', () => {
  it('lists budgets with limit, spent and remaining', async () => {
    mockApi({ 'GET /api/budgets': [budget()], 'GET /api/categories': categories });
    renderWithProviders(<BudgetsPage />);
    const row = await screen.findByTestId('budget-row');
    expect(row).toHaveTextContent('Groceries');
    expect(row).toHaveTextContent('$800.00');
    expect(row).toHaveTextContent('$600.00');
    expect(row).toHaveTextContent('$200.00');
    expect(screen.getByTestId('month-select')).toBeInTheDocument();
  });

  it('shows over-budget styling text', async () => {
    mockApi({
      'GET /api/budgets': [budget({ spentCents: 90000, remainingCents: -10000, percentUsed: 112.5 })],
      'GET /api/categories': categories,
    });
    renderWithProviders(<BudgetsPage />);
    expect(await screen.findByText('Over budget')).toBeInTheDocument();
  });

  it('creates a budget from expense categories only', async () => {
    const { calls } = mockApi({
      'GET /api/budgets': [],
      'GET /api/categories': categories,
      'POST /api/budgets': () => ({ status: 201, body: { id: 3 } }),
    });
    renderWithProviders(<BudgetsPage />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add budget' }));
    const select = screen.getByLabelText('Category');
    expect(within(select).queryByText('Salary')).not.toBeInTheDocument();
    await userEvent.selectOptions(select, 'Rent');
    await userEvent.type(screen.getByLabelText('Limit'), '1500');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({ categoryId: 2, limitCents: 150000 }));
    expect(await screen.findByText('Budget added')).toBeInTheDocument();
  });

  it('surfaces a duplicate-budget conflict', async () => {
    mockApi({
      'GET /api/budgets': [],
      'GET /api/categories': categories,
      'POST /api/budgets': () => ({ status: 409, body: { error: { code: 'CONFLICT', message: 'A budget already exists' } } }),
    });
    renderWithProviders(<BudgetsPage />);
    await screen.findByTestId('empty-state');
    await userEvent.click(screen.getByRole('button', { name: 'Add budget' }));
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await userEvent.type(screen.getByLabelText('Limit'), '10');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('A budget already exists');
  });

  it('deletes after confirmation', async () => {
    const { calls } = mockApi({
      'GET /api/budgets': [budget()],
      'GET /api/categories': categories,
      'DELETE /api/budgets/1': () => ({ status: 204 }),
    });
    renderWithProviders(<BudgetsPage />);
    const row = await screen.findByTestId('budget-row');
    await userEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(await screen.findByText(/deleted/)).toBeInTheDocument();
  });
});

describe('TransactionsPage', () => {
  const rows = Array.from({ length: 20 }, (_, i) => tx(i + 1));

  it('renders rows, page info and paginates', async () => {
    const { calls } = mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': ({ url }: { url: URL }) => ({
        body: { data: url.searchParams.get('page') === '2' ? [tx(21)] : rows, page: Number(url.searchParams.get('page') ?? 1), pageSize: 20, total: 21 },
      }),
    });
    renderWithProviders(<TransactionsPage />);
    expect(await screen.findAllByTestId('transaction-row')).toHaveLength(20);
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    expect(screen.getAllByTestId('transaction-row')[0]).toHaveTextContent('-$12.50');
    await userEvent.click(screen.getByTestId('pagination-next'));
    expect(await screen.findByText('Item 21')).toBeInTheDocument();
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    expect(calls.some((c) => c.url.includes('page=2'))).toBe(true);
  });

  it('sends the type filter and debounced search to the API', async () => {
    const { calls } = mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': { data: [], page: 1, pageSize: 20, total: 0 },
    });
    renderWithProviders(<TransactionsPage />);
    await screen.findByTestId('empty-state');
    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'income');
    await userEvent.type(screen.getByTestId('search-input'), 'rent');
    await waitFor(() => expect(calls.at(-1)?.url).toContain('q=rent'));
    expect(calls.at(-1)?.url).toContain('type=income');
    expect(calls.at(-1)?.url).toContain('pageSize=20');
    const values = within(screen.getByTestId('filter-type')).getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(values).toEqual(['', 'expense', 'income']);
  });

  it('opens the add form via "Add transaction"', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': { data: [], page: 1, pageSize: 20, total: 0 },
    });
    renderWithProviders(<TransactionsPage />);
    await screen.findByTestId('empty-state');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(screen.getByRole('dialog', { name: 'Add transaction' })).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toBeInTheDocument();
  });

  it('edits with a pre-filled form and deletes after confirmation', async () => {
    const { calls } = mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': { data: [tx(1, { amountCents: 123456, notes: 'hi' })], page: 1, pageSize: 20, total: 1 },
      'DELETE /api/transactions/1': () => ({ status: 204 }),
    });
    renderWithProviders(<TransactionsPage />);
    const row = await screen.findByTestId('transaction-row');
    await userEvent.click(within(row).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('1234.56');
    expect(screen.getByLabelText('Notes')).toHaveValue('hi');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(await screen.findByText('Transaction deleted')).toBeInTheDocument();
  });

  it('downloads the CSV for the current filters', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': { data: [tx(1)], page: 1, pageSize: 20, total: 1 },
    });
    const clicked: string[] = [];
    const spy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.getAttribute('href') ?? '');
    });
    renderWithProviders(<TransactionsPage />);
    await screen.findByTestId('transaction-row');
    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'expense');
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(clicked[0]).toBe('/api/transactions/export.csv?type=expense&sort=-date');
    spy.mockRestore();
  });
});
