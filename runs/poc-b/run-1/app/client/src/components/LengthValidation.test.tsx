import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CategoryForm } from './CategoryForm';
import { TransactionForm } from './TransactionForm';
import { categories, mockApi, renderWithProviders } from '../test/helpers';

afterEach(() => vi.unstubAllGlobals());

describe('over-limit input is accepted by the field and rejected by validation', () => {
  it('category Name over 40 characters shows an error and makes no API call', async () => {
    const { fn } = mockApi({});
    renderWithProviders(<CategoryForm onSaved={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'a'.repeat(41) } });
    expect(screen.getByLabelText('Name')).toHaveValue('a'.repeat(41));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('form-error')).toHaveTextContent('40');
    expect(fn).not.toHaveBeenCalled();
  });

  it('transaction Description over 120 characters shows an error', async () => {
    const { fn } = mockApi({});
    renderWithProviders(<TransactionForm categories={categories} onSaved={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'a'.repeat(121) } });
    expect(screen.getByLabelText('Description')).toHaveValue('a'.repeat(121));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent ?? '');
    expect(errors.some((t) => t.includes('120'))).toBe(true);
    expect(fn).not.toHaveBeenCalled();
  });

  it('transaction Notes over 500 characters shows an error', async () => {
    const { fn } = mockApi({});
    renderWithProviders(<TransactionForm categories={categories} onSaved={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'a'.repeat(501) } });
    expect(screen.getByLabelText('Notes')).toHaveValue('a'.repeat(501));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const errors = screen.getAllByTestId('form-error').map((e) => e.textContent ?? '');
    expect(errors.some((t) => t.includes('500'))).toBe(true);
    expect(fn).not.toHaveBeenCalled();
  });
});
