import { Modal } from './Modal';
import { Button } from './ui';

interface ConfirmDialogProps {
  title: string;
  message: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, message, busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={busy ? () => undefined : onCancel} size="sm">
      <p className="text-sm text-slate-700">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={busy}>
          Confirm
        </Button>
      </div>
    </Modal>
  );
}
