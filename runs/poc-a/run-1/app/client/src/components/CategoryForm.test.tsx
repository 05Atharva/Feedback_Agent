import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
import { mockFetch, renderWithProviders } from '../test-utils';
import type { Category } from '../types';
import { CategoryForm } from './CategoryForm';

const existing: Category = { id: 7, name: 'Groceries', type: 'expense', color: '#22c55e', createdAt: '', updatedAt: '' };

describe('CategoryForm', () => {
  it('has labelled Name, Type and Color fields; type is enabled when creating', () => {
    renderWithProviders(<CategoryForm onSaved={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Name')).toBeEnabled();
    expect(screen.getByLabelText('Type')).toBeEnabled();
    expect(screen.getByLabelText('Color')).toHaveAttribute('type', 'color');
  });

  it('disables the type when editing and only patches name and color', async () => {
    const fetchMock = mockFetch(() => ({ body: { ...existing, name: 'Food' } }));
    const onSaved = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<CategoryForm initial={existing} onSaved={onSaved} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Type')).toBeDisabled();
    expect(screen.getByLabelText('Name')).toHaveValue('Groceries');

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Food');
    fireEvent.change(screen.getByLabelText('Color'), { target: { value: '#ff0000' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/categories/7');
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ name: 'Food', color: '#ff0000' });
  });

  it('validates the name', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CategoryForm onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name is required');
    await user.type(screen.getByLabelText('Name'), 'x'.repeat(41));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('Name must be 40 characters or fewer');
  });

  it('shows a duplicate-name conflict on the name field', async () => {
    mockFetch(() => ({
      status: 409,
      body: { error: { code: 'CONFLICT', message: 'A expense category named "Food" already exists.' } },
    }));
    const user = userEvent.setup();
    renderWithProviders(<CategoryForm onSaved={vi.fn()} onCancel={vi.fn()} />);
    await user.type(screen.getByLabelText('Name'), 'Food');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('form-error')).toHaveTextContent('already exists');
  });
});
