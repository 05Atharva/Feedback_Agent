import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { categories, mockFetch, renderWithProviders } from '../test-utils';
import Categories from './Categories';

function routes(onDelete?: () => { status: number; body?: unknown }) {
  return mockFetch((url, init) => {
    if (url.pathname === '/api/categories' && (init.method ?? 'GET') === 'GET') return { body: categories };
    if (url.pathname === '/api/categories' && init.method === 'POST') {
      return { status: 201, body: { ...categories[0], id: 99, name: 'Fun' } };
    }
    if (init.method === 'DELETE' && onDelete) return onDelete();
    return undefined;
  });
}

describe('Categories page', () => {
  it('groups categories by type and filters with the segmented control', async () => {
    routes();
    const user = userEvent.setup();
    renderWithProviders(<Categories />);
    expect(await screen.findAllByTestId('category-row')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: /Expense categories/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Income categories/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Income' }));
    const rows = screen.getAllByTestId('category-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Salary');
  });

  it('shows the server message in a toast when a category in use cannot be deleted', async () => {
    const message = "This category is used by 12 transactions and 1 budget and can't be deleted.";
    routes(() => ({ status: 409, body: { error: { code: 'CATEGORY_IN_USE', message } } }));
    const user = userEvent.setup();
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent(message);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByTestId('category-row')).toHaveLength(3);
  });

  it('deletes an unused category after confirmation', async () => {
    const fetchMock = routes(() => ({ status: 204 }));
    const user = userEvent.setup();
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category "Rent" deleted');
    expect(fetchMock.mock.calls.some((c) => c[0] === '/api/categories/2' && c[1]?.method === 'DELETE')).toBe(true);
  });

  it('creates a category from the modal form', async () => {
    const fetchMock = routes();
    const user = userEvent.setup();
    renderWithProviders(<Categories />);
    await screen.findAllByTestId('category-row');
    await user.click(screen.getByRole('button', { name: 'Add category' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Fun');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('toast')).toHaveTextContent('Category added');
    const post = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body))).toEqual({ name: 'Fun', type: 'expense', color: '#6366f1' });
  });

  it('edits with the type locked', async () => {
    routes();
    const user = userEvent.setup();
    renderWithProviders(<Categories />);
    const rows = await screen.findAllByTestId('category-row');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Type')).toBeDisabled();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Groceries');
  });

  it('shows an empty state with no categories', async () => {
    mockFetch(() => ({ body: [] }));
    renderWithProviders(<Categories />);
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('No categories yet');
  });
});
