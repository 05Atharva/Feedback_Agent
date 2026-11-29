interface Props {
  percent: number;
  over?: boolean;
  label: string;
  color?: string;
}

/** Budget progress bar; over-budget is shown in a distinct red style. */
export function ProgressBar({ percent, over = false, label, color }: Props) {
  const width = Math.max(0, Math.min(100, percent));
  const warn = !over && percent >= 85;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percent))}
      aria-valuetext={`${percent}% used${over ? ', over budget' : ''}`}
      className={`h-2.5 w-full overflow-hidden rounded-full ${over ? 'bg-rose-100' : 'bg-slate-100'}`}
    >
      <div
        className={`h-full rounded-full transition-all ${over ? 'bg-rose-600' : warn ? 'bg-amber-500' : ''}`}
        style={{ width: `${width}%`, backgroundColor: over || warn ? undefined : (color ?? '#4f46e5') }}
      />
    </div>
  );
}
