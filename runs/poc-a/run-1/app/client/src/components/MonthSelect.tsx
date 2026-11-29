import { useId } from 'react';
import { isValidMonth } from '../lib/date';
import { inputClass } from './ui';

export function MonthSelect({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800">
        Month
      </label>
      <input
        id={id}
        data-testid="month-select"
        type="month"
        className={`${inputClass} w-44`}
        value={value}
        onChange={(e) => {
          if (isValidMonth(e.target.value)) onChange(e.target.value);
        }}
      />
    </div>
  );
}
