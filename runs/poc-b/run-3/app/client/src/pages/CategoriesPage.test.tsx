import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api, ApiError } from '../api/client';
import { CATEGORIES, renderApp } from '../test/utils';
import CategoriesPage from './CategoriesPage';

describe('CategoriesPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('groups categories by type and shows a swatch per row', async () => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES);
    renderApp(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');
    expect(rows).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Expense categories' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Income categories' })).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('img', { name: 'Color #22c55e' })).toBeInTheDocument();
  });

  it('shows the server message when deleting a category that is in use', async () => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES);
    vi.spyOn(api, 'deleteCategory').mockRejectedValue(
      new ApiError(409, 'CATEGORY_IN_USE', 'Category is referenced by 4 transactions and cannot be deleted'),
    );
    renderApp(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');
    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category is referenced by 4 transactions and cannot be deleted');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables the type field while editing but not while creating', async () => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES);
    renderApp(<CategoriesPage />);
    const rows = await screen.findAllByTestId('category-row');

    await userEvent.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Type')).toBeDisabled();
    expect(screen.getByLabelText('Name')).toHaveValue('Groceries');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    expect(screen.getByLabelText('Type')).toBeEnabled();
    expect(screen.getByLabelText('Color')).toBeInTheDocument();
  });

  it('validates the name and reports a duplicate-name conflict next to the field', async () => {
    vi.spyOn(api, 'categories').mockResolvedValue(CATEGORIES);
    const create = vi.spyOn(api, 'createCategory').mockRejectedValue(new ApiError(409, 'CONFLICT', 'A category with this name already exists'));
    renderApp(<CategoriesPage />);
    await screen.findAllByTestId('category-row');
    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name is required');
    expect(create).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Name'), 'Groceries');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ name: 'Groceries', type: 'expense', color: '#6366f1' }));
    expect(await screen.findByTestId('form-error')).toHaveTextContent('already exists');
    expect(screen.getByTestId('toast')).toHaveTextContent('already exists');
  });

  it('shows an empty state when there are no categories', async () => {
    vi.spyOn(api, 'categories').mockResolvedValue([]);
    renderApp(<CategoriesPage />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
  });
});
