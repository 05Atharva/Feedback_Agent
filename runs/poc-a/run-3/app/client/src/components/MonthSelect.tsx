import { useId } from 'react';
import { isValidMonth } from '../lib/dates';

interface MonthSelectProps {
  value: string;
  onChange: (month: string) => void;
  label?: string;
}

export function MonthSelect({ value, onChange, label = 'Month' }: MonthSelectProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type="month"
        data-testid="month-select"
        value={value}
        onChange={(e) => {
          if (isValidMonth(e.target.value)) onChange(e.target.value);
        }}
        className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm"
      />
    </div>
  );
}
