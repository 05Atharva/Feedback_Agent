export function budgetStatus(percent: number): 'ok' | 'warn' | 'over' {
  if (percent > 100) return 'over';
  if (percent >= 80) return 'warn';
  return 'ok';
}

const barColors = { ok: 'bg-indigo-600', warn: 'bg-amber-500', over: 'bg-red-600' } as const;

export function BudgetBar({ percent, label }: { percent: number; label: string }) {
  const status = budgetStatus(percent);
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      aria-valuetext={`${percent}% used`}
      data-status={status}
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className={`h-full rounded-full ${barColors[status]}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function OverBudgetBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 ring-1 ring-inset ring-red-200">
      Over budget
    </span>
  );
}
