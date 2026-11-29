import type { ReactNode } from "react";
import { InboxIcon } from "./Icons";

interface EmptyStateProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <div
      data-testid="empty-state"
      className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"
    >
      <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-700">
        <InboxIcon width={28} height={28} />
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
