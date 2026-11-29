import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, budget, categories, json, mockFetch, renderApp, stamp, tx } from '../test/helpers';
import { BudgetForm } from './BudgetForm';
import { CategoryForm } from './CategoryForm';
import { TransactionForm } from './TransactionForm';

afterEach(() => vi.unstubAllGlobals());

describe('TransactionForm', () => {
  it('exposes every required label', () => {
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    for (const label of ['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('shows field-level errors next to fields and does not call the API', async () => {
    const user = userEvent.setup();
    const { fn } = mockFetch({});
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.clear(screen.getByLabelText('Date'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent);
    expect(errors).toEqual(expect.arrayContaining(['Amount is required', 'Category is required', 'Date is required', 'Description is required']));
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
    expect(fn).not.toHaveBeenCalled();
  });

  it('only offers categories matching the selected type', async () => {
    const user = userEvent.setup();
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    const select = screen.getByLabelText('Category');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a category', 'Groceries', 'Rent']);
    await user.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a category', 'Salary']);
  });

  it('resets a category that no longer matches when the type changes', async () => {
    const user = userEvent.setup();
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await user.selectOptions(screen.getByLabelText('Type'), 'income');
    expect(screen.getByLabelText('Category')).toHaveValue('');
  });

  it('converts the decimal amount to cents and posts the transaction', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const { calls } = mockFetch({ 'POST /transactions': () => json(tx(9), 201) });
    renderApp(<TransactionForm categories={categories} onSaved={onSaved} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Amount'), '1,234.50');
    await user.selectOptions(screen.getByLabelText('Category'), 'Rent');
    await user.clear(screen.getByLabelText('Date'));
    await user.type(screen.getByLabelText('Date'), '2026-03-07');
    await user.type(screen.getByLabelText('Description'), '  March rent ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({
      type: 'expense',
      amountCents: 123450,
      categoryId: 2,
      date: '2026-03-07',
      description: 'March rent',
      notes: null,
    });
    expect(screen.getByTestId('toast')).toHaveTextContent('Transaction added');
  });

  it('pre-fills when editing and PATCHes', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({ 'PATCH /transactions/4': () => json(tx(4)) });
    renderApp(
      <TransactionForm
        categories={categories}
        initial={tx(4, { amountCents: 999, description: 'Coffee beans', notes: 'dark roast' })}
        onSaved={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('Amount')).toHaveValue('9.99');
    expect(screen.getByLabelText('Description')).toHaveValue('Coffee beans');
    expect(screen.getByLabelText('Notes')).toHaveValue('dark roast');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.method).toBe('PATCH');
    expect((calls[0]!.body as { amountCents: number }).amountCents).toBe(999);
  });

  it('maps server validation details to the matching fields and toasts the error', async () => {
    const user = userEvent.setup();
    mockFetch({
      'POST /transactions': () => apiError(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'categoryId', message: 'category type does not match' }]),
    });
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Amount'), '5');
    await user.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await user.type(screen.getByLabelText('Description'), 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('category type does not match')).toHaveAttribute('data-testid', 'form-error');
    expect(screen.getByTestId('toast')).toHaveTextContent('Validation failed');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('shows a loading state while saving', async () => {
    const user = userEvent.setup();
    let release: (r: Response) => void = () => undefined;
    mockFetch({ 'POST /transactions': () => new Promise<Response>((r) => (release = r)) });
    renderApp(<TransactionForm categories={categories} onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Amount'), '5');
    await user.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await user.type(screen.getByLabelText('Description'), 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    release(json(tx(1), 201));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });
});

describe('CategoryForm', () => {
  it('has Name, Type and Color labels and validates the name', async () => {
    const user = userEvent.setup();
    renderApp(<CategoryForm onSaved={vi.fn()} onCancel={vi.fn()} />);
    for (const label of ['Name', 'Type', 'Color']) expect(screen.getByLabelText(label)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name is required');
  });

  it('creates a category with a lower-case color', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const { calls } = mockFetch({ 'POST /categories': () => json(categories[0], 201) });
    renderApp(<CategoryForm onSaved={onSaved} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Name'), ' Fun ');
    await user.selectOptions(screen.getByLabelText('Type'), 'income');
    await user.click(screen.getByRole('button', { name: 'Preset #ec4899' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({ name: 'Fun', type: 'income', color: '#ec4899' });
  });

  it('disables the type field when editing and only patches name and color', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({ 'PATCH /categories/3': () => json({ ...categories[2], name: 'Pay', ...stamp }) });
    renderApp(<CategoryForm initial={categories[2]} onSaved={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Type')).toBeDisabled();
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Pay');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toEqual({ name: 'Pay', color: '#f59e0b' });
  });

  it('shows duplicate-name conflicts from the server', async () => {
    const user = userEvent.setup();
    mockFetch({ 'POST /categories': () => apiError(409, 'CONFLICT', 'A category with this name already exists') });
    renderApp(<CategoryForm onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Name'), 'Groceries');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    alerts.forEach((a) => expect(a).toHaveTextContent('already exists'));
    expect(screen.getByTestId('toast')).toHaveTextContent('already exists');
  });
});

describe('BudgetForm', () => {
  it('has Category and Limit labels and validates', async () => {
    const user = userEvent.setup();
    renderApp(<BudgetForm month="2026-03" categories={[categories[0]!]} onSaved={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    expect(screen.getByLabelText('Limit')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByTestId('form-error')).toHaveLength(2);
  });

  it('creates a budget in cents for the selected month', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const { calls } = mockFetch({ 'POST /budgets': () => json(budget(1), 201) });
    renderApp(<BudgetForm month="2026-03" categories={[categories[0]!]} onSaved={onSaved} onCancel={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText('Category'), 'Groceries');
    await user.type(screen.getByLabelText('Limit'), '400');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls[0]!.body).toEqual({ categoryId: 1, month: '2026-03', limitCents: 40000 });
  });

  it('edits only the limit', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({ 'PATCH /budgets/5': () => json(budget(5)) });
    renderApp(<BudgetForm month="2026-03" categories={[]} initial={budget(5)} onSaved={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Category')).toBeDisabled();
    expect(screen.getByLabelText('Limit')).toHaveValue('500.00');
    await user.clear(screen.getByLabelText('Limit'));
    await user.type(screen.getByLabelText('Limit'), '650.25');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.body).toEqual({ limitCents: 65025 });
  });
});
