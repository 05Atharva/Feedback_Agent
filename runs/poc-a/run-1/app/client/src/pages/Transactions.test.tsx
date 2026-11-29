import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { categories, makeTx, mockFetch, renderWithProviders, requestedUrls } from '../test-utils';
import Transactions from './Transactions';

function page(total: number, data = [makeTx(), makeTx({ id: 2, type: 'income', categoryId: 3, amountCents: 500000, description: 'Paycheck' })], pageNo = 1) {
  return { data, page: pageNo, pageSize: 20, total };
}

function routes(handler?: (url: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined) {
  return mockFetch((url, init) => {
    const custom = handler?.(url, init);
    if (custom) return custom;
    if (url.pathname === '/api/categories') return { body: categories };
    if (url.pathname === '/api/transactions' && (init.method ?? 'GET') === 'GET') {
      return { body: page(2) };
    }
    return undefined;
  });
}

const listCalls = (fn: ReturnType<typeof mockFetch>) =>
  requestedUrls(fn).filter((u) => u.pathname === '/api/transactions');

describe('Transactions page', () => {
  it('renders rows with category, type and signed amounts', async () => {
    routes();
    renderWithProviders(<Transactions />);
    const rows = await screen.findAllByTestId('transaction-row');
    expect(rows).toHaveLength(2);
    await waitFor(() => expect(within(rows[0]!).getByText('Groceries')).toBeInTheDocument());
    expect(within(rows[0]!).getByText('-$12.50')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Mar 5, 2026')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('+$5,000.00')).toBeInTheDocument();
    expect(rows[1]).toHaveAttribute('data-type', 'income');
  });

  it('requests page 1 with the default sort and page size 20', async () => {
    const fetchMock = routes();
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');
    const url = listCalls(fetchMock)[0]!;
    expect(url.searchParams.get('page')).toBe('1');
    expect(url.searchParams.get('pageSize')).toBe('20');
    expect(url.searchParams.get('sort')).toBe('-date');
    expect(url.searchParams.has('type')).toBe(false);
  });

  it('puts the type, category, date range and sort filters in the request query', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');

    const typeSelect = screen.getByTestId('filter-type');
    expect(within(typeSelect).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['', 'expense', 'income']);
    await user.selectOptions(typeSelect, 'expense');
    await waitFor(() => expect(listCalls(fetchMock).at(-1)!.searchParams.get('type')).toBe('expense'));

    await user.selectOptions(screen.getByLabelText('Group'), 'Rent');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-03-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-03-31' } });
    await user.selectOptions(screen.getByLabelText('Sort by'), 'amount');

    await waitFor(() => {
      const q = listCalls(fetchMock).at(-1)!.searchParams;
      expect(q.get('type')).toBe('expense');
      expect(q.get('categoryId')).toBe('2');
      expect(q.get('from')).toBe('2026-03-01');
      expect(q.get('to')).toBe('2026-03-31');
      expect(q.get('sort')).toBe('amount');
      expect(q.get('page')).toBe('1');
    });
  });

  it('debounces the text search', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');
    const before = listCalls(fetchMock).length;
    await user.type(screen.getByTestId('search-input'), 'cof');
    expect(listCalls(fetchMock)).toHaveLength(before);
    await waitFor(() => expect(listCalls(fetchMock).at(-1)!.searchParams.get('q')).toBe('cof'));
    expect(listCalls(fetchMock)).toHaveLength(before + 1);
  });

  it('paginates with disabled buttons at both ends and shows page and total', async () => {
    const fetchMock = routes((url) => {
      if (url.pathname !== '/api/transactions') return undefined;
      const p = Number(url.searchParams.get('page'));
      return { body: page(45, [makeTx({ id: p, description: `Row on page ${p}` })], p) };
    });
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    expect(await screen.findByText('Row on page 1')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    expect(screen.getByTestId('pagination-next')).toBeEnabled();

    await user.click(screen.getByTestId('pagination-next'));
    expect(await screen.findByText('Row on page 2')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByTestId('pagination-next'));
    expect(await screen.findByText('Row on page 3')).toBeInTheDocument();
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    expect(screen.getByTestId('pagination-prev')).toBeEnabled();

    await user.click(screen.getByTestId('pagination-prev'));
    await screen.findByText('Row on page 2');
    expect(listCalls(fetchMock).map((u) => u.searchParams.get('page'))).toEqual(['1', '2', '3', '2']);
  });

  it('links Export CSV to the current filters and sort', async () => {
    routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');
    await user.selectOptions(screen.getByTestId('filter-type'), 'income');
    const link = screen.getByRole('button', { name: 'Export CSV' });
    await waitFor(() =>
      expect(link).toHaveAttribute('href', '/api/transactions/export.csv?type=income&sort=-date'),
    );
  });

  it('shows the empty state and lets filters be cleared', async () => {
    routes((url) =>
      url.pathname === '/api/transactions' ? { body: { data: [], page: 1, pageSize: 20, total: 0 } } : undefined,
    );
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No transactions yet');
    await user.selectOptions(screen.getByTestId('filter-type'), 'income');
    await waitFor(() => expect(screen.getByTestId('empty-state')).toHaveTextContent('No transactions match your filters'));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('filter-type')).toHaveValue('');
  });

  it('confirms before deleting, then deletes, toasts and reloads', async () => {
    const fetchMock = routes((url, init) =>
      url.pathname === '/api/transactions/1' && init.method === 'DELETE' ? { status: 204 } : undefined,
    );
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    const rows = await screen.findAllByTestId('transaction-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Weekly shop');
    expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(false);

    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction deleted');
    expect(fetchMock.mock.calls.some((c) => c[0] === '/api/transactions/1' && c[1]?.method === 'DELETE')).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cancelling the confirm dialog does not delete', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    const rows = await screen.findAllByTestId('transaction-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(false);
  });

  it('opens the add modal, closes on Escape and locks background scroll meanwhile', async () => {
    routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    await screen.findAllByTestId('transaction-row');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add transaction' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAccessibleName('New transaction');
    expect(document.body.style.overflow).toBe('hidden');
    expect(within(dialog).getByLabelText('Type')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('opens the edit form pre-filled from the row', async () => {
    routes();
    const user = userEvent.setup();
    renderWithProviders(<Transactions />);
    const rows = await screen.findAllByTestId('transaction-row');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Description')).toHaveValue('Paycheck');
    expect(within(dialog).getByLabelText('Amount')).toHaveValue('5000.00');
    expect(within(dialog).getByLabelText('Type')).toHaveValue('income');
  });

  it('shows the server error when the list cannot be loaded', async () => {
    routes((url) =>
      url.pathname === '/api/transactions'
        ? { status: 400, body: { error: { code: 'VALIDATION_ERROR', message: 'from must not be after to', details: [{ field: 'from', message: 'bad' }] } } }
        : undefined,
    );
    renderWithProviders(<Transactions />);
    expect(await screen.findByRole('alert')).toHaveTextContent('from must not be after to');
  });
});
