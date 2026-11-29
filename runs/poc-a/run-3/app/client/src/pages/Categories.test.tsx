import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Categories } from './Categories';
import { errorBody, makeCategory, mockApi, renderWithProviders } from '../test/utils';

afterEach(() => vi.unstubAllGlobals());

const categories = [
  makeCategory({ id: 1, name: 'Groceries', type: 'expense' }),
  makeCategory({ id: 3, name: 'Salary', type: 'income', color: '#3b82f6' }),
];

describe('Categories page', () => {
  it('groups categories by type and shows swatches', async () => {
    mockApi({ 'GET /api/categories': categories });
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    expect(rows).toHaveLength(2);
    expect(screen.getByRole('heading', { name: /Expense categories/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Income categories/ })).toBeInTheDocument();
  });

  it('shows an empty state with no categories', async () => {
    mockApi({ 'GET /api/categories': [] });
    renderWithProviders(<Categories />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
  });

  it('shows the server message when deleting an in-use category', async () => {
    mockApi({
      'GET /api/categories': categories,
      'DELETE /api/categories/1': () => ({ status: 409, body: errorBody('CATEGORY_IN_USE', 'Category is used by 3 transactions and cannot be deleted') }),
    });
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    const toast = await screen.findByTestId('toast');
    expect(toast).toHaveTextContent('Category is used by 3 transactions and cannot be deleted');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes with a success toast', async () => {
    mockApi({ 'GET /api/categories': categories, 'DELETE /api/categories/3': () => ({ status: 204 }) });
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[1]!).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category deleted');
  });

  it('validates name and creates a category', async () => {
    let body: unknown;
    mockApi({
      'GET /api/categories': categories,
      'POST /api/categories': (_u: URL, init: RequestInit | undefined) => {
        body = JSON.parse(String(init?.body));
        return { status: 201, body: makeCategory({ id: 9, name: 'Fun', type: 'expense' }) };
      },
    });
    renderWithProviders(<Categories />);
    await screen.findAllByTestId('category-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name is required');
    await userEvent.type(screen.getByLabelText('Name'), ' Fun ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category added');
    expect(body).toEqual({ name: 'Fun', type: 'expense', color: '#6366f1' });
  });

  it('disables the type field when editing and surfaces CONFLICT', async () => {
    mockApi({
      'GET /api/categories': categories,
      'PATCH /api/categories/1': () => ({ status: 409, body: errorBody('CONFLICT', 'A category with that name already exists') }),
    });
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Type')).toBeDisabled();
    expect(screen.getByLabelText('Name')).toHaveValue('Groceries');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('A category with that name already exists');
    expect(screen.getByTestId('form-error')).toHaveTextContent('A category with that name already exists');
  });
});
