import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/helpers';
import { ConfirmDialog } from './ConfirmDialog';
import { Field } from './Field';
import { Layout } from './Layout';
import { Modal } from './Modal';
import { MonthPicker } from './MonthPicker';
import { OverBudgetNote, ProgressBar, budgetTone } from './ProgressBar';
import { EmptyState, ErrorState, LoadingState } from './states';
import { useToast } from './Toast';

function ToastButtons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success('Saved it')}>ok</button>
      <button onClick={() => toast.error('Broke it')}>bad</button>
    </>
  );
}

describe('Toast', () => {
  it('shows success and error messages in a toast element and can dismiss them', async () => {
    const user = userEvent.setup();
    renderApp(<ToastButtons />);
    await user.click(screen.getByText('ok'));
    await user.click(screen.getByText('bad'));
    // Only the latest toast is shown, so there is exactly one element with the test id.
    const toast = screen.getByTestId('toast');
    expect(toast).toHaveTextContent('Broke it');
    expect(toast).not.toHaveTextContent('Saved it');
    expect(toast).toHaveAttribute('role', 'alert');
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
  });

  it('throws without a provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<ToastButtons />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe('ConfirmDialog', () => {
  it('calls confirm and cancel handlers', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog title="Delete thing?" message="Really?" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole('dialog', { name: 'Delete thing?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('disables actions while busy', () => {
    render(<ConfirmDialog title="t" message="m" busy onConfirm={() => undefined} onCancel={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});

describe('Modal', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        {open && (
          <Modal title="Hello" onClose={() => setOpen(false)}>
            <input aria-label="first" />
            <button>last</button>
          </Modal>
        )}
      </>
    );
  }

  it('focuses the first field, traps Tab, closes on Escape and restores focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByText('open');
    await user.click(opener);
    expect(screen.getByLabelText('first')).toHaveFocus();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('closes via the close button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText('open'));
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Field', () => {
  it('associates label and error with the control', () => {
    render(
      <Field label="Amount" error="Amount is required" hint="e.g. 12.50">
        <input />
      </Field>,
    );
    const input = screen.getByLabelText('Amount');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('form-error')).toHaveTextContent('Amount is required');
    expect(input).toHaveAccessibleDescription(/Amount is required/);
  });

  it('renders no error element when valid', () => {
    render(
      <Field label="Name">
        <input />
      </Field>,
    );
    expect(screen.queryByTestId('form-error')).not.toBeInTheDocument();
  });
});

describe('ProgressBar', () => {
  it('classifies budget tone', () => {
    expect(budgetTone(10)).toBe('ok');
    expect(budgetTone(80)).toBe('warn');
    expect(budgetTone(100)).toBe('warn');
    expect(budgetTone(100.1)).toBe('over');
  });
  it('caps width at 100% and exposes progressbar semantics', () => {
    render(<ProgressBar percent={140} label="Food budget used" />);
    const bar = screen.getByRole('progressbar', { name: 'Food budget used' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('100%');
    expect((bar.firstElementChild as HTMLElement).className).toContain('bg-rose-600');
  });
  it('describes the overspend', () => {
    render(<OverBudgetNote overByCents={2550} />);
    expect(screen.getByText('Over budget by $25.50')).toBeInTheDocument();
  });
});

describe('states', () => {
  it('renders empty, loading and error states', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    render(
      <>
        <EmptyState title="Nothing here">Add something</EmptyState>
        <LoadingState />
        <ErrorState message="It broke" onRetry={retry} />
      </>,
    );
    expect(screen.getByTestId('empty-state')).toHaveTextContent('Nothing here');
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('alert')).toHaveTextContent('It broke');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});

describe('MonthPicker', () => {
  it('exposes a month input and previous/next controls', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<MonthPicker value="2026-01" onChange={onChange} />);
    expect(screen.getByTestId('month-select')).toHaveValue('2026-01');
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(onChange).toHaveBeenLastCalledWith('2025-12');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-02');
  });
});

describe('Layout', () => {
  it('has a nav with the four named links', () => {
    render(
      <MemoryRouter initialEntries={['/budgets']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Layout>
          <p>content</p>
        </Layout>
      </MemoryRouter>,
    );
    const nav = screen.getByTestId('nav');
    for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
      expect(nav).toContainElement(screen.getByRole('link', { name }));
    }
    expect(screen.getByRole('link', { name: 'Budgets' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
  });
});
