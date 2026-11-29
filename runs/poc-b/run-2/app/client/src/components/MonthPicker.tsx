import { isValidMonth, shiftMonth } from '../lib/format';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

interface MonthPickerProps {
  value: string;
  onChange: (month: string) => void;
  id?: string;
}

export function MonthPicker({ value, onChange, id = 'month-select' }: MonthPickerProps) {
  return (
    <div className="flex items-end gap-1">
      <button type="button" className="icon-btn border border-slate-300 bg-white shadow-sm" aria-label="Previous month" onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeftIcon />
      </button>
      <div>
        <label htmlFor={id} className="sr-only">
          Month
        </label>
        <input
          id={id}
          data-testid="month-select"
          type="month"
          className="input w-44"
          value={value}
          onChange={(e) => {
            if (isValidMonth(e.target.value)) onChange(e.target.value);
          }}
        />
      </div>
      <button type="button" className="icon-btn border border-slate-300 bg-white shadow-sm" aria-label="Next month" onClick={() => onChange(shiftMonth(value, 1))}>
        <ChevronRightIcon />
      </button>
    </div>
  );
}
