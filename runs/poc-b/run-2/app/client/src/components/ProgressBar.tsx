import { AlertIcon } from './icons';
import { formatCents } from '../lib/format';

interface ProgressBarProps {
  percent: number;
  label: string;
}

export function budgetTone(percent: number): 'ok' | 'warn' | 'over' {
  if (percent > 100) return 'over';
  if (percent >= 80) return 'warn';
  return 'ok';
}

const barColor = { ok: 'bg-emerald-600', warn: 'bg-amber-500', over: 'bg-rose-600' } as const;

export function ProgressBar({ percent, label }: ProgressBarProps) {
  const tone = budgetTone(percent);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percent))}
      aria-valuetext={`${percent}% used`}
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className={`h-full rounded-full transition-all ${barColor[tone]}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </div>
  );
}

export function OverBudgetNote({ overByCents }: { overByCents: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
      <AlertIcon width={14} height={14} />
      Over budget by {formatCents(overByCents)}
    </span>
  );
}
