import { isValidMonth, monthLabel, shiftMonth } from '../lib/dates';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { inputClass } from './Field';

interface Props {
  value: string;
  onChange: (month: string) => void;
  id?: string;
}

/** Month selector: native month input with previous/next arrows. Value is YYYY-MM. */
export function MonthPicker({ value, onChange, id = 'month-select' }: Props) {
  const step = (delta: number) => onChange(shiftMonth(value, delta));
  const btn =
    'inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50';
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Month
      </label>
      <button type="button" className={btn} aria-label={`Previous month, ${monthLabel(shiftMonth(value, -1))}`} onClick={() => step(-1)}>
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
        className={`${inputClass} !w-44`}
      />
      <button type="button" className={btn} aria-label={`Next month, ${monthLabel(shiftMonth(value, 1))}`} onClick={() => step(1)}>
        <ChevronRightIcon />
      </button>
    </div>
  );
}
