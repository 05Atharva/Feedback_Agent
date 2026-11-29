import { screen } from '@testing-library/react';
import { BudgetForm } from './BudgetForm';
import { CategoryForm } from './CategoryForm';
import { TransactionForm } from './TransactionForm';
import { categories, renderWithProviders } from '../test/helpers';

const CONTROLS = ['INPUT', 'SELECT', 'TEXTAREA'];

function expectControls(labels: string[]) {
  for (const label of labels) {
    const el = screen.getByLabelText(label);
    expect(CONTROLS).toContain(el.tagName);
  }
}

describe('form label association', () => {
  it('transaction form labels resolve to form controls', () => {
    renderWithProviders(<TransactionForm categories={categories} onSaved={() => {}} onCancel={() => {}} />);
    expectControls(['Type', 'Amount', 'Category', 'Date', 'Description', 'Notes']);
  });

  it('category form labels resolve to form controls', () => {
    renderWithProviders(<CategoryForm onSaved={() => {}} onCancel={() => {}} />);
    expectControls(['Name', 'Type', 'Color']);
    expect(screen.getByLabelText('Color')).toHaveAttribute('type', 'color');
  });

  it('budget form labels resolve to form controls', () => {
    renderWithProviders(<BudgetForm categories={categories} month="2025-01" onSaved={() => {}} onCancel={() => {}} />);
    expectControls(['Category', 'Limit']);
  });
});
