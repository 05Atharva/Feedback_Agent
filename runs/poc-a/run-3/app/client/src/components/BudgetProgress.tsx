interface ProgressBarProps {
  spentCents: number;
  limitCents: number;
  percentUsed: number;
  label: string;
}

export function isOverBudget(spentCents: number, limitCents: number): boolean {
  return spentCents > limitCents;
}

/** Progress bar; turns red (and is flagged with data-over="true") when spending exceeds the limit. */
export function ProgressBar({ spentCents, limitCents, percentUsed, label }: ProgressBarProps) {
  const over = isOverBudget(spentCents, limitCents);
  const width = Math.max(0, Math.min(100, percentUsed));
  const tone = over ? 'bg-rose-600' : percentUsed >= 80 ? 'bg-amber-500' : 'bg-emerald-600';
  return (
    <div
      role="progressbar"
      aria-label={`${label} budget used`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percentUsed))}
      aria-valuetext={`${percentUsed}% used${over ? ', over budget' : ''}`}
      data-over={over ? 'true' : 'false'}
      className={`h-2.5 w-full overflow-hidden rounded-full ${over ? 'bg-rose-100' : 'bg-slate-100'}`}
    >
      <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function OverBudgetBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
      <span aria-hidden="true">&#9650;</span> Over budget
    </span>
  );
}
