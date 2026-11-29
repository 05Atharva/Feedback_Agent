interface Props {
  percent: number;
  label: string;
}

/** Budget progress bar. Over 100% switches to the warning (red) style. */
export function ProgressBar({ percent, label }: Props) {
  const over = percent > 100;
  const near = !over && percent >= 85;
  const fill = over ? 'bg-red-600' : near ? 'bg-amber-500' : 'bg-emerald-600';
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percent))}
      aria-valuetext={`${percent}% used${over ? ', over budget' : ''}`}
      className={`h-2.5 w-full overflow-hidden rounded-full ${over ? 'bg-red-100' : 'bg-slate-200'}`}
    >
      <div className={`h-full rounded-full transition-all ${fill}`} style={{ width: `${Math.min(100, Math.max(percent, 0))}%` }} />
    </div>
  );
}
