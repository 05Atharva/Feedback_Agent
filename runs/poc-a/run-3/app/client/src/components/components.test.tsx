import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
import { Layout } from './Layout';
import { Modal } from './Modal';
import { MonthSelect } from './MonthSelect';
import { ProgressBar } from './BudgetProgress';
import { ToastProvider, useToast } from './Toast';
import { FormField } from './FormField';

afterEach(() => vi.useRealTimers());

describe('ConfirmDialog', () => {
  it('calls onConfirm / onCancel from the Confirm and Cancel buttons', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog title="Delete thing" message="Really?" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByRole('dialog', { name: 'Delete thing' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and disables buttons while busy', async () => {
    const onCancel = vi.fn();
    const { rerender } = render(<ConfirmDialog title="T" message="M" onConfirm={() => undefined} onCancel={onCancel} />);
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    rerender(<ConfirmDialog title="T" message="M" busy onConfirm={() => undefined} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  });
});

describe('Modal', () => {
  it('focuses the first field and traps Tab inside', async () => {
    render(
      <Modal title="Demo" onClose={() => undefined}>
        <FormField label="Name">{(p) => <input {...p} />}</FormField>
        <button type="button">Go</button>
      </Modal>,
    );
    expect(screen.getByLabelText('Name')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Go' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
  });
});

describe('FormField', () => {
  it('shows an error with the form-error test id and links it to the input', () => {
    render(<FormField label="Amount" error="Amount is required">{(p) => <input {...p} />}</FormField>);
    const input = screen.getByLabelText('Amount');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('form-error')).toHaveTextContent('Amount is required');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByTestId('form-error').id);
  });
});

function Pusher() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success('Saved it')}>ok</button>
      <button onClick={() => toast.error('Broke it')}>bad</button>
    </>
  );
}

describe('Toast', () => {
  it('shows success and error toasts, dismissible and auto-expiring', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <ToastProvider>
        <Pusher />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByText('ok'));
    expect(screen.getByTestId('toast')).toHaveTextContent('Saved it');
    await userEvent.click(screen.getByText('bad'));
    expect(screen.getAllByTestId('toast')).toHaveLength(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Broke it');
    await userEvent.click(screen.getAllByRole('button', { name: 'Dismiss notification' })[0]!);
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
  });

  it('throws when used outside a provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Pusher />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe('MonthSelect', () => {
  it('is an input[type=month] with the test id and reports valid changes', async () => {
    const onChange = vi.fn();
    render(<MonthSelect value="2026-03" onChange={onChange} />);
    const el = screen.getByTestId('month-select') as HTMLInputElement;
    expect(el.type).toBe('month');
    expect(el.value).toBe('2026-03');
    expect(screen.getByLabelText('Month')).toBe(el);
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(el, { target: { value: '2026-04' } });
    expect(onChange).toHaveBeenCalledWith('2026-04');
  });
});

describe('ProgressBar', () => {
  it('flags over-budget spending and caps the width at 100%', () => {
    render(<ProgressBar spentCents={15000} limitCents={10000} percentUsed={150} label="Food" />);
    const bar = screen.getByRole('progressbar', { name: 'Food budget used' });
    expect(bar).toHaveAttribute('data-over', 'true');
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('100%');
  });
});

describe('Layout', () => {
  it('renders the nav with four named links', () => {
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('nav')).toBeInTheDocument();
    for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });
});
