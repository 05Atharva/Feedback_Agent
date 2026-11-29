import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Transactions } from './Transactions';
import { errorBody, makeCategory, makeTransaction, mockApi, renderWithProviders } from '../test/utils';

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: 'Groceries', type: 'expense', color: '#22c55e' }),
  makeCategory({ id: 2, name: 'Rent', type: 'expense', color: '#ef4444' }),
  makeCategory({ id: 3, name: 'Salary', type: 'income', color: '#3b82f6' }),
];

function listResponse(total = 2, page = 1) {
  return {
    data: [
      makeTransaction({ id: 11, description: 'Weekly shop', amountCents: 123450, categoryId: 1 }),
      makeTransaction({ id: 12, description: 'March pay', type: 'income', amountCents: 500000, categoryId: 3 }),
    ],
    page,
    pageSize: 20,
    total,
  };
}

function setup(extra: Record<string, unknown> = {}, total = 2) {
  const fetchMock = mockApi({
    'GET /api/categories': categories,
    'GET /api/transactions': (url: URL) => ({ body: listResponse(total, Number(url.searchParams.get('page') ?? 1)) }),
    ...extra,
  });
  renderWithProviders(<Transactions />);
  return fetchMock;
}

const urls = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.map((c) => String(c[0]));

describe('Transactions page', () => {
  it('renders rows with formatted amounts, category and type', async () => {
    setup();
    const rows = await screen.findAllByTestId('transaction-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Weekly shop')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('$1,234.50')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Groceries')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('income')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows an empty state when there are no transactions', async () => {
    mockApi({ 'GET /api/categories': [], 'GET /api/transactions': { data: [], page: 1, pageSize: 20, total: 0 } });
    renderWithProviders(<Transactions />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No transactions yet');
    expect(screen.queryByTestId('pagination-next')).not.toBeInTheDocument();
  });

  it('shows a visible error with retry when loading fails', async () => {
    mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': () => ({ status: 500, body: errorBody('INTERNAL_ERROR', 'Something broke on the server') }),
    });
    renderWithProviders(<Transactions />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Something broke on the server');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('validates the form client-side and shows field errors without calling the API', async () => {
    const fetchMock = setup();
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent);
    expect(errors).toEqual(expect.arrayContaining(['Amount is required', 'Category is required', 'Description is required']));
    expect(fetchMock.mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === 'POST')).toBe(false);

    await userEvent.type(screen.getByLabelText('Amount'), '12.345');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByTestId('form-error').some((e) => /2 decimal/.test(e.textContent ?? ''))).toBe(true);
  });

  it('has no ambiguous labels and makes the page inert while the form is open', async () => {
    setup();
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    // Playwright-style getByLabel is a case-insensitive substring match.
    for (const word of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes', 'Name', 'Color', 'Limit']) {
      const n = screen.queryAllByLabelText(new RegExp(word, 'i')).length;
      expect(n, `label ${word}`).toBeLessThanOrEqual(1);
    }
    const background = screen.getByTestId('search-input').closest('body > div') as HTMLElement;
    expect(background).toHaveAttribute('inert');
    expect(background).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(background).not.toHaveAttribute('inert');
  });

  it('only offers categories matching the selected type', async () => {
    setup();
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    const dialog = screen.getByRole('dialog');
    const category = within(dialog).getByLabelText('Category');
    const optionNames = () => within(category).getAllByRole('option').map((o) => o.textContent);
    expect(optionNames()).toEqual(['Select a category', 'Groceries', 'Rent']);
    await userEvent.selectOptions(within(dialog).getByLabelText('Type'), 'income');
    expect(optionNames()).toEqual(['Select a category', 'Salary']);
  });

  it('creates a transaction with integer cents, then toasts and reloads', async () => {
    let body: Record<string, unknown> = {};
    const fetchMock = setup({
      'POST /api/transactions': (_u: URL, init: RequestInit | undefined) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return { status: 201, body: makeTransaction({ id: 99 }) };
      },
    });
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    await userEvent.type(screen.getByLabelText('Amount'), '12.50');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await userEvent.type(screen.getByLabelText('Description'), '  Lunch ');
    await userEvent.type(screen.getByLabelText('Notes'), 'with team');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction added');
    expect(body).toMatchObject({ type: 'expense', amountCents: 1250, categoryId: 1, description: 'Lunch', notes: 'with team' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(urls(fetchMock).filter((u) => u.startsWith('/api/transactions?')).length).toBeGreaterThanOrEqual(2);
  });

  it('maps server 400 details onto field errors', async () => {
    setup({
      'POST /api/transactions': () => ({
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'Validation failed', [{ field: 'categoryId', message: 'category type must match transaction type' }]),
      }),
    });
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    await userEvent.type(screen.getByLabelText('Amount'), '5');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await userEvent.type(screen.getByLabelText('Description'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('form-error')).toHaveTextContent('Category type must match transaction type');
  });

  it('pre-fills the form when editing and PATCHes', async () => {
    const patched = vi.fn();
    setup({
      'PATCH /api/transactions/11': (_u: URL, init: RequestInit | undefined) => {
        patched(JSON.parse(String(init?.body)));
        return { body: makeTransaction({ id: 11 }) };
      },
    });
    const rows = await screen.findAllByTestId('transaction-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('1234.50');
    expect(screen.getByLabelText('Description')).toHaveValue('Weekly shop');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction updated');
    expect(patched).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 123450, description: 'Weekly shop' }));
  });

  it('asks for confirmation before deleting', async () => {
    const removed = vi.fn();
    setup({
      'DELETE /api/transactions/11': () => {
        removed();
        return { status: 204 };
      },
    });
    const rows = await screen.findAllByTestId('transaction-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    expect(removed).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction deleted');
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it('paginates server-side with 20 per page', async () => {
    const fetchMock = setup({}, 45);
    await screen.findAllByTestId('transaction-row');
    expect(screen.getByText(/Page 1 of 3/)).toBeInTheDocument();
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    await userEvent.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(screen.getByText(/Page 2 of 3/)).toBeInTheDocument());
    expect(urls(fetchMock).some((u) => u.includes('page=2') && u.includes('pageSize=20'))).toBe(true);
    expect(screen.getByTestId('pagination-prev')).toBeEnabled();
    await userEvent.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(screen.getByText(/Page 3 of 3/)).toBeInTheDocument());
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    await userEvent.click(screen.getByTestId('pagination-prev'));
    await waitFor(() => expect(screen.getByText(/Page 2 of 3/)).toBeInTheDocument());
  });

  it('sends filters (type, search) to the API and resets to page 1', async () => {
    const fetchMock = setup({}, 45);
    await screen.findAllByTestId('transaction-row');
    await userEvent.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(screen.getByText(/Page 2 of 3/)).toBeInTheDocument());
    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'income');
    await waitFor(() => expect(screen.getByText(/Page 1 of 3/)).toBeInTheDocument());
    await userEvent.type(screen.getByTestId('search-input'), 'pay');
    await waitFor(() => expect(urls(fetchMock).some((u) => u.includes('type=income') && u.includes('q=pay'))).toBe(true));
    const filterCategory = screen.getByLabelText('Group');
    expect(within(filterCategory).getAllByRole('option').map((o) => o.textContent)).toEqual(['All categories', 'Salary']);
  });

  it('exports CSV using the current filters', async () => {
    const createUrl = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() }));
    const fetchMock = mockApi({
      'GET /api/categories': categories,
      'GET /api/transactions': listResponse(),
      'GET /api/transactions/export.csv': { body: 'id,date' },
    });
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');
    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'expense');
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(createUrl).toHaveBeenCalled());
    const exportUrl = urls(fetchMock).find((u) => u.startsWith('/api/transactions/export.csv'));
    expect(exportUrl).toContain('type=expense');
    expect(exportUrl).not.toContain('page=');
  });
});
