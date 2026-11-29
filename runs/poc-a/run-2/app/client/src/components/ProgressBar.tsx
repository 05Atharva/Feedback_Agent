import { budgetTone } from "../lib/budget";

interface ProgressBarProps {
  percent: number;
  label: string;
}

const fill = { ok: "bg-emerald-700", warn: "bg-amber-700", over: "bg-rose-600" } as const;

/** Progress bar; turns amber near the limit and red when over budget. */
export function ProgressBar({ percent, label }: ProgressBarProps) {
  const tone = budgetTone(percent);
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percent))}
      aria-valuetext={`${percent}% used${tone === "over" ? ", over budget" : ""}`}
      data-over={tone === "over" ? "true" : undefined}
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className={`h-full rounded-full transition-[width] ${fill[tone]}`} style={{ width: `${width}%` }} />
    </div>
  );
}

export function OverBudgetBadge() {
  return (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
      Over budget
    </span>
  );
}
