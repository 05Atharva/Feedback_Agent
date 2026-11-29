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
    <Modal title={title} description={message} onClose={onCancel} size="sm">
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={busy} data-autofocus>
          Confirm
        </Button>
      </div>
    </Modal>
  );
}
