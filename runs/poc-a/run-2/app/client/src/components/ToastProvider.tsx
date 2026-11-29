import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ToastContext } from "../hooks/useToast";
import type { ToastApi } from "../hooks/useToast";
import { AlertIcon, CheckIcon, XIcon } from "./Icons";

interface ToastItem {
  id: number;
  kind: "success" | "error";
  message: string;
}

const DURATION: Record<ToastItem["kind"], number> = { success: 5000, error: 8000 };

/** Shows one notification at a time; a new one replaces the current one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);

  const show = useCallback((kind: ToastItem["kind"], message: string) => {
    setToast({ id: Date.now() + Math.random(), kind, message });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({ success: (m) => show("success", m), error: (m) => show("error", m) }),
    [show],
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), DURATION[toast.kind]);
    return () => clearTimeout(id);
  }, [toast]);

  const isError = toast?.kind === "error";

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4 md:justify-end md:pr-8">
        <div aria-live={isError ? "assertive" : "polite"} role={isError ? "alert" : "status"} className="w-full max-w-sm">
          {toast && (
            <div
              key={toast.id}
              data-testid="toast"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${
                isError
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
              }`}
            >
              <span className={`mt-0.5 shrink-0 ${isError ? "text-rose-700" : "text-emerald-700"}`}>
                {isError ? <AlertIcon width={18} height={18} /> : <CheckIcon width={18} height={18} />}
              </span>
              <span className="flex-1 text-sm font-medium">{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="-mr-1 rounded p-1 text-slate-600 hover:bg-black/5"
              >
                <XIcon width={16} height={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </ToastContext.Provider>
  );
}
