import { Button } from './Button';
import { Modal } from './Modal';

interface Props {
  title: string;
  message: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, message, busy = false, onConfirm, onCancel }: Props) {
  return (
    <Modal title={title} onClose={onCancel} busy={busy} size="sm">
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button onClick={onCancel} disabled={busy} data-autofocus>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={busy}>
          Confirm
        </Button>
      </div>
    </Modal>
  );
}
