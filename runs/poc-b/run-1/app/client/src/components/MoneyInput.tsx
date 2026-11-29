import { forwardRef, type InputHTMLAttributes } from 'react';
import { inputClass } from './Field';

/** Text input for decimal dollar amounts (parsed to cents by lib/money). */
export const MoneyInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>>(
  function MoneyInput({ className = '', ...rest }, ref) {
    return (
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-500">
          $
        </span>
        <input
          ref={ref}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          className={`${inputClass} pl-7 tabular-nums ${className}`}
          {...rest}
        />
      </div>
    );
  },
);
