import { useId } from 'react';
import { isValidMonth, shiftMonth } from '../lib/dates';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

interface Props {
  value: string;
  onChange: (month: string) => void;
}

export function MonthSelect({ value, onChange }: Props) {
  const id = useId();
  const step =
    'inline-flex h-10 w-10 items-center justify-center text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-500';
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-slate-600">
        Month
      </label>
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <button type="button" className={step} aria-label="Previous month" onClick={() => onChange(shiftMonth(value, -1))}>
          <ChevronLeftIcon />
        </button>
        <input
          id={id}
          data-testid="month-select"
          type="month"
          value={value}
          onChange={(e) => {
            if (isValidMonth(e.target.value)) onChange(e.target.value);
          }}
          className="h-10 border-x border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent-500"
        />
        <button type="button" className={step} aria-label="Next month" onClick={() => onChange(shiftMonth(value, 1))}>
          <ChevronRightIcon />
        </button>
      </div>
    </div>
  );
}
