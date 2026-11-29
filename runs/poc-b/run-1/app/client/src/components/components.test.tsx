import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState, ErrorState } from './EmptyState';
import { Modal } from './Modal';
import { MonthPicker } from './MonthPicker';
import { ProgressBar } from './ProgressBar';
import { useToast } from './Toast';
import { renderWithProviders } from '../test/helpers';

describe('ConfirmDialog', () => {
  it('is an accessible modal dialog with Confirm and Cancel', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderWithProviders(<ConfirmDialog title="Delete thing" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} />);
    const dialog = screen.getByRole('dialog', { name: 'Delete thing' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    const onCancel = vi.fn();
    renderWithProviders(<ConfirmDialog title="T" message="M" onConfirm={() => {}} onCancel={onCancel} />);
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('Modal focus management', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        {open && (
          <Modal title="Edit" onClose={() => setOpen(false)}>
            <input aria-label="First" />
            <button>Last</button>
          </Modal>
        )}
      </>
    );
  }

  it('focuses the first field, traps Tab and restores focus on close', async () => {
    renderWithProviders(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    expect(screen.getByLabelText('First')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast.success('Saved it')}>ok</button>
        <button onClick={() => toast.error('Broke it')}>bad</button>
      </>
    );
  }

  it('shows success and error messages in toast elements and can dismiss them', async () => {
    renderWithProviders(<Trigger />);
    await userEvent.click(screen.getByText('ok'));
    await userEvent.click(screen.getByText('bad'));
    const toasts = screen.getAllByTestId('toast');
    expect(toasts).toHaveLength(2);
    expect(toasts[0]).toHaveTextContent('Saved it');
    expect(toasts[1]).toHaveTextContent('Broke it');
    expect(toasts[1]).toHaveAttribute('role', 'alert');
    await userEvent.click(screen.getAllByRole('button', { name: 'Dismiss notification' })[0] as HTMLElement);
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
  });

  it('auto-dismisses after a while', async () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<Trigger />);
      act(() => screen.getByText('ok').click());
      expect(screen.getByTestId('toast')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(7000);
      });
      expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('small components', () => {
  it('EmptyState exposes the empty-state testid', () => {
    renderWithProviders(<EmptyState title="Nothing" message="Add stuff" />);
    expect(screen.getByTestId('empty-state')).toHaveTextContent('Nothing');
  });

  it('ErrorState offers retry', async () => {
    const retry = vi.fn();
    renderWithProviders(<ErrorState message="Boom" onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Boom');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  it('ProgressBar flags over-budget values', () => {
    renderWithProviders(<ProgressBar percent={130} label="Food" />);
    const bar = screen.getByRole('progressbar', { name: 'Food' });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuetext', expect.stringContaining('over budget'));
  });

  it('MonthPicker steps months and exposes a YYYY-MM month input', async () => {
    const onChange = vi.fn();
    renderWithProviders(<MonthPicker value="2026-01" onChange={onChange} />);
    expect(screen.getByTestId('month-select')).toHaveValue('2026-01');
    await userEvent.click(screen.getByRole('button', { name: /^Previous month/ }));
    expect(onChange).toHaveBeenLastCalledWith('2025-12');
    await userEvent.click(screen.getByRole('button', { name: /^Next month/ }));
    expect(onChange).toHaveBeenLastCalledWith('2026-02');
  });
});
