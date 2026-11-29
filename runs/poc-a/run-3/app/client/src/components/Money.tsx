import { formatCents } from '../lib/money';

interface MoneyProps {
  cents: number;
  tone?: 'expense' | 'income' | 'net' | 'plain';
  className?: string;
  'data-testid'?: string;
}

/** Formatted currency text; `net` tone colors by sign. */
export function Money({ cents, tone = 'plain', className = '', ...rest }: MoneyProps) {
  const color =
    tone === 'expense'
      ? 'text-rose-700'
      : tone === 'income'
        ? 'text-emerald-700'
        : tone === 'net'
          ? cents < 0
            ? 'text-rose-700'
            : 'text-emerald-700'
          : '';
  return (
    <span className={`tabular-nums ${color} ${className}`} data-testid={rest['data-testid']}>
      {formatCents(cents)}
    </span>
  );
}
