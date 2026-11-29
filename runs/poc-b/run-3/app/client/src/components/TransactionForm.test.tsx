import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/client';
import { CATEGORIES, renderApp } from '../test/utils';
import { TransactionForm } from './TransactionForm';

function setup(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const onCancel = vi.fn();
  renderApp(<TransactionForm categories={CATEGORIES} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
}

const optionNames = (select: HTMLElement) => within(select).getAllByRole('option').map((o) => o.textContent);

describe('TransactionForm', () => {
  it('exposes every required label', () => {
    setup();
    for (const label of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('only offers categories that match the selected type', async () => {
    setup();
    const category = screen.getByLabelText('Category');
    expect(optionNames(category)).toEqual(['Select a category', 'Groceries', 'Rent']);
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(optionNames(category)).toEqual(['Select a category', 'Salary']);
  });

  it('clears a selected category that no longer matches after the type changes', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    expect(screen.getByLabelText('Category')).toHaveValue('1');
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(screen.getByLabelText('Category')).toHaveValue('');
  });

  it('shows field-level errors and does not submit invalid data', async () => {
    const { onSubmit } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent);
    expect(errors).toEqual(expect.arrayContaining(['Amount is required', 'Select a category', 'Description is required']));
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects more than two decimals', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('Amount'), '1.234');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByTestId('form-error').map((e) => e.textContent)).toContain('Use at most 2 decimal places');
  });

  it('submits integer cents and trimmed values', async () => {
    const { onSubmit } = setup();
    await userEvent.type(screen.getByLabelText('Amount'), '12.50');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await userEvent.clear(screen.getByLabelText('Date'));
    await userEvent.type(screen.getByLabelText('Date'), '2026-03-05');
    await userEvent.type(screen.getByLabelText('Description'), '  Weekly shop ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'expense',
      amountCents: 1250,
      categoryId: 1,
      date: '2026-03-05',
      description: 'Weekly shop',
      notes: null,
    });
  });

  it('maps server validation details to fields and shows the message in a toast', async () => {
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', 'Category type does not match', [{ field: 'categoryId', message: 'type mismatch' }]));
    setup(onSubmit);
    await userEvent.type(screen.getByLabelText('Amount'), '5');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await userEvent.type(screen.getByLabelText('Description'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category type does not match');
    expect(screen.getByTestId('form-error')).toHaveTextContent('Type mismatch');
  });
});
