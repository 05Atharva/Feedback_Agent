import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../api/client';
import type { Transaction, TransactionPage } from '../api/types';
import { CATEGORIES, renderApp } from '../test/utils';
import TransactionsPage from './TransactionsPage';

const tx = (id: number, over: Partial<Transaction> = {}): Transaction => ({
  id,
  type: 'expense',
  amountCents: 1250,
  categoryId: 1,
  date: '2026-03-05',
  description: `Item ${id}`,
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...over,
});

const page = (data: Transaction[], total = data.length, p = 1): TransactionPage => ({ data, page: p, pageSize: 20, total });

describe('TransactionsPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES);
  });
  afterEach(() => vi.restoreAllMocks());

  it('lists rows with formatted amounts and distinguishes income from expense', async () => {
    vi.spyOn(api, 'transactions').mockResolvedValue(
      page([tx(1), tx(2, { type: 'income', categoryId: 3, amountCents: 500000, description: 'Paycheck' })]),
    );
    renderApp(<TransactionsPage />);
    const rows = await screen.findAllByTestId('transaction-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('$12.50')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Expense')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Groceries')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('$5,000.00')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Income')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('sends the type filter to the API and resets to page 1', async () => {
    const spy = vi.spyOn(api, 'transactions').mockResolvedValue(page([tx(1)], 45));
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');

    await userEvent.click(screen.getByTestId('pagination-next'));
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 20 })));

    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'income');
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'income', page: 1 })));
    const values = within(screen.getByTestId('filter-type')).getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(values).toEqual(['', 'expense', 'income']);
  });

  it('debounces the text search', async () => {
    const spy = vi.spyOn(api, 'transactions').mockResolvedValue(page([tx(1)]));
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    await userEvent.type(screen.getByTestId('search-input'), 'coffee');
    await waitFor(() => expect(spy).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'coffee' })));
    const searchCalls = spy.mock.calls.filter(([f]) => f.q);
    expect(searchCalls).toHaveLength(1);
  });

  it('disables previous on the first page and next on the last', async () => {
    vi.spyOn(api, 'transactions').mockResolvedValue(page([tx(1)], 20));
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    expect(screen.getByTestId('pagination-next')).toBeDisabled();
    expect(screen.getByText(/showing 1.1 of 20/i)).toBeInTheDocument();
  });

  it('shows an empty state with a way to clear active filters', async () => {
    vi.spyOn(api, 'transactions').mockResolvedValue(page([]));
    renderApp(<TransactionsPage />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent(/no transactions yet/i);
    await userEvent.type(screen.getByTestId('search-input'), 'zzz');
    expect(await screen.findByText('No matching transactions')).toBeInTheDocument();
    expect(screen.getAllByTestId('empty-state')).toHaveLength(1);
  });

  it('confirms before deleting and reports success', async () => {
    const list = vi.spyOn(api, 'transactions').mockResolvedValue(page([tx(1)]));
    const del = vi.spyOn(api, 'deleteTransaction').mockResolvedValue(undefined);
    renderApp(<TransactionsPage />);
    const row = (await screen.findAllByTestId('transaction-row'))[0]!;
    await userEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    expect(del).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith(1));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction deleted');
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates a transaction from the modal form, sending cents', async () => {
    vi.spyOn(api, 'transactions').mockResolvedValue(page([]));
    const create = vi.spyOn(api, 'createTransaction').mockResolvedValue(tx(9));
    renderApp(<TransactionsPage />);
    await screen.findByTestId('empty-state');
    await userEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Amount'), '7.05');
    await userEvent.selectOptions(within(dialog).getByLabelText('Category'), 'Rent');
    await userEvent.type(within(dialog).getByLabelText('Description'), 'Parking');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 705, categoryId: 2, description: 'Parking', type: 'expense' })));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction added');
  });

  it('downloads the export for the current filters', async () => {
    vi.spyOn(api, 'transactions').mockResolvedValue(page([tx(1)]));
    const exp = vi.spyOn(api, 'exportTransactions').mockResolvedValue(new Blob(['id\n']));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderApp(<TransactionsPage />);
    await screen.findAllByTestId('transaction-row');
    await userEvent.selectOptions(screen.getByTestId('filter-type'), 'expense');
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(exp).toHaveBeenCalledWith(expect.objectContaining({ type: 'expense' })));
    expect(await screen.findByTestId('toast')).toHaveTextContent(/export/i);
    expect(click).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalled();
  });
});
