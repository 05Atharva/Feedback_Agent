import { useId } from "react";
import { isValidMonth, shiftMonth } from "../lib/dates";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";
import { controlClass } from "./Fields";

interface MonthPickerProps {
  value: string;
  onChange: (month: string) => void;
}

/** Month selector: native month input (data-testid="month-select") with previous/next buttons. */
export function MonthPicker({ value, onChange }: MonthPickerProps) {
  const id = useId();
  const stepClass =
    "inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50";
  return (
    <div className="flex items-end gap-2">
      <button type="button" className={stepClass} aria-label="Previous month" onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeftIcon width={18} height={18} />
      </button>
      <div>
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700">
          Month
        </label>
        <input
          id={id}
          type="month"
          data-testid="month-select"
          value={value}
          placeholder="YYYY-MM"
          onChange={(e) => {
            if (isValidMonth(e.target.value)) onChange(e.target.value);
          }}
          className={`${controlClass} w-44`}
        />
      </div>
      <button type="button" className={stepClass} aria-label="Next month" onClick={() => onChange(shiftMonth(value, 1))}>
        <ChevronRightIcon width={18} height={18} />
      </button>
    </div>
  );
}
