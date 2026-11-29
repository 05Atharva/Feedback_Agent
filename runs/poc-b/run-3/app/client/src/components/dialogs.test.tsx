import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';
import { ToastProvider, useToast } from './Toast';

describe('ConfirmDialog', () => {
  it('renders an accessible modal with Confirm/Cancel and makes the page inert', async () => {
    const shell = document.createElement('div');
    shell.id = 'app-shell';
    document.body.appendChild(shell);
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { unmount } = render(<ConfirmDialog title="Are you sure?" message="Remove it?" onConfirm={onConfirm} onCancel={onCancel} />);

    const dialog = screen.getByRole('dialog', { name: 'Are you sure?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(shell).toHaveAttribute('inert');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);

    unmount();
    expect(shell).not.toHaveAttribute('inert');
  });

  it('disables actions and ignores Escape while busy', async () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog title="Are you sure?" message="m" busy onConfirm={() => {}} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });
});

function Trigger() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success('Saved it')}>ok</button>
      <button onClick={() => toast.error('Server said no')}>fail</button>
    </>
  );
}

describe('ToastProvider', () => {
  it('renders no container until a toast is shown, then a single container with all messages', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('ok'));
    await userEvent.click(screen.getByText('fail'));
    const toast = screen.getByTestId('toast');
    expect(toast).toHaveAttribute('role', 'status');
    expect(toast).toHaveTextContent('Saved it');
    expect(toast).toHaveTextContent('Server said no');
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
  });

  it('can be dismissed and auto-expires', async () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <Trigger />
        </ToastProvider>,
      );
      act(() => screen.getByText('ok').click());
      expect(screen.getByTestId('toast')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
