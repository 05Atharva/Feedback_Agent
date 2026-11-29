import { createPortal } from 'react-dom';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertIcon, CheckIcon, CloseIcon } from './icons';

type ToastKind = 'success' | 'error';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToast((t) => (t && t.id === id ? null : t)), []);

  const push = useCallback(
    (kind: ToastKind, message: string) => {
      const id = nextId.current++;
      setToast({ id, kind, message });
      setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 5000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m) }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div
          data-keep-active=""
          className="pointer-events-none fixed inset-x-3 top-3 z-[60] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-96"
        >
          {toast && (
            <div
              key={toast.id}
              data-testid="toast"
              role={toast.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3 pr-2 shadow-lg ${
                toast.kind === 'error' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <span className={`mt-0.5 ${toast.kind === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>
                {toast.kind === 'error' ? <AlertIcon /> : <CheckIcon />}
              </span>
              <p className="flex-1 pt-0.5 text-sm font-medium">{toast.message}</p>
              <button type="button" className="icon-btn h-7 w-7" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>
                <CloseIcon width={16} height={16} />
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
