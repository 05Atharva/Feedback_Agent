import type { ReactNode } from 'react';
import { AlertIcon, InboxIcon } from './icons';

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-12 text-sm text-slate-600">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
      <span className="text-rose-700">
        <AlertIcon width={28} height={28} />
      </span>
      <p className="text-sm font-medium text-rose-900">{message}</p>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div data-testid="empty-state" className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-600">
        <InboxIcon />
      </span>
      <p className="text-base font-semibold text-slate-900">{title}</p>
      {children && <div className="max-w-sm text-sm text-slate-600">{children}</div>}
    </div>
  );
}
