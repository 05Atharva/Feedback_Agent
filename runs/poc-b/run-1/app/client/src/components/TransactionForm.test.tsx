import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TransactionForm } from './TransactionForm';
import { categories, mockApi, renderWithProviders } from '../test/helpers';

afterEach(() => vi.unstubAllGlobals());

function setup(onSaved = vi.fn()) {
  renderWithProviders(<TransactionForm categories={categories} onSaved={onSaved} onCancel={() => {}} />);
  return onSaved;
}

describe('TransactionForm', () => {
  it('has labelled fields and Save/Cancel buttons', () => {
    setup();
    for (const label of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('only offers categories matching the selected type', async () => {
    setup();
    const category = screen.getByLabelText('Category');
    const names = () => within(category).getAllByRole('option').map((o) => o.textContent);
    expect(names()).toEqual(['Select a category', 'Groceries', 'Rent']);
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(names()).toEqual(['Select a category', 'Salary']);
  });

  it('clears an incompatible category when the type changes', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(screen.getByLabelText('Category')).toHaveValue('');
  });

  it('shows field-level errors and does not submit invalid data', async () => {
    const { fn } = mockApi({});
    const onSaved = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent);
    expect(errors).toEqual(expect.arrayContaining(['Amount is required', 'Choose a category', 'Description is required']));
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
    expect(fn).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('rejects more than two decimals', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('Amount'), '1.234');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Use at most 2 decimal places')).toBeInTheDocument();
  });

  it('sends integer cents and shows a success toast', async () => {
    const { calls } = mockApi({ 'POST /api/transactions': () => ({ status: 201, body: { id: 9 } }) });
    const onSaved = setup();
    await userEvent.type(screen.getByLabelText('Amount'), '12.50');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await userEvent.type(screen.getByLabelText('Description'), '  Weekly shop ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls[0]?.body).toMatchObject({
      type: 'expense',
      amountCents: 1250,
      categoryId: 1,
      description: 'Weekly shop',
      notes: null,
    });
    expect(screen.getByTestId('toast')).toHaveTextContent('Transaction added');
  });

  it('maps server validation details onto fields and toasts the message', async () => {
    mockApi({
      'POST /api/transactions': () => ({
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: [{ field: 'categoryId', message: 'category does not exist' }],
          },
        },
      }),
    });
    setup();
    await userEvent.type(screen.getByLabelText('Amount'), '5');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await userEvent.type(screen.getByLabelText('Description'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('category does not exist')).toHaveAttribute('data-testid', 'form-error');
    expect(screen.getByTestId('toast')).toHaveTextContent('Invalid request');
  });
});
