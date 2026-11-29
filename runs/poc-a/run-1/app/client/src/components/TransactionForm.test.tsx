import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Category } from '../types';
import { categories, makeTx, mockFetch, renderWithProviders } from '../test-utils';
import { TransactionForm } from './TransactionForm';

const cats = categories as unknown as Category[];

function setup(props: Partial<React.ComponentProps<typeof TransactionForm>> = {}) {
  const onSaved = vi.fn();
  const onCancel = vi.fn();
  renderWithProviders(<TransactionForm categories={cats} onSaved={onSaved} onCancel={onCancel} {...props} />);
  return { onSaved, onCancel, user: userEvent.setup() };
}

describe('TransactionForm', () => {
  it('exposes every field by its label', () => {
    setup();
    for (const label of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('shows field-level errors and does not call the API when invalid', async () => {
    const fetchMock = mockFetch(() => ({ status: 201, body: {} }));
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent);
    expect(errors).toEqual(['Amount is required', 'Select a category', 'Description is required']);
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects more than two decimals', async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText('Amount'), '1.234');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Amount can have at most 2 decimal places')).toHaveAttribute('data-testid', 'form-error');
  });

  it('only offers categories of the selected type and resets the choice when the type changes', async () => {
    const { user } = setup();
    const category = screen.getByLabelText('Category');
    expect(within(category).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Select a category',
      'Groceries',
      'Rent',
    ]);
    await user.selectOptions(category, 'Groceries');
    expect(category).toHaveValue('1');

    await user.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(within(category).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Select a category',
      'Salary',
    ]);
    expect(category).toHaveValue('');
  });

  it('submits the amount as integer cents with trimmed text', async () => {
    const fetchMock = mockFetch(() => ({ status: 201, body: makeTx({ id: 9 }) }));
    const { user, onSaved } = setup();
    await user.type(screen.getByLabelText('Amount'), '19.99');
    await user.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await user.clear(screen.getByLabelText('Date'));
    await user.type(screen.getByLabelText('Date'), '2026-03-05');
    await user.type(screen.getByLabelText('Description'), '  March rent  ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/transactions');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      type: 'expense',
      amountCents: 1999,
      categoryId: 2,
      date: '2026-03-05',
      description: 'March rent',
      notes: null,
    });
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction added');
  });

  it('pre-fills when editing and sends a PATCH', async () => {
    const fetchMock = mockFetch(() => ({ body: makeTx({ id: 5 }) }));
    const { user, onSaved } = setup({ initial: makeTx({ id: 5, amountCents: 1250, notes: 'n' }) });
    expect(screen.getByLabelText('Amount')).toHaveValue('12.50');
    expect(screen.getByLabelText('Category')).toHaveValue('1');
    expect(screen.getByLabelText('Notes')).toHaveValue('n');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/transactions/5');
    expect(fetchMock.mock.calls[0]![1]?.method).toBe('PATCH');
    expect(await screen.findByTestId('toast')).toHaveTextContent('Transaction updated');
  });

  it('maps server validation details onto fields', async () => {
    mockFetch(() => ({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid',
          details: [{ field: 'categoryId', message: 'category type must match' }],
        },
      },
    }));
    const { user, onSaved } = setup({ initial: makeTx() });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('category type must match')).toHaveAttribute('data-testid', 'form-error');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows unexpected server errors in the form and a toast', async () => {
    mockFetch(() => ({ status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Something broke on our side.' } } }));
    const { user } = setup({ initial: makeTx() });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Something broke on our side.');
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });

  it('calls onCancel', async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
