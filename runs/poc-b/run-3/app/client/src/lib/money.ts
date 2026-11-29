/** Money helpers. All amounts on the wire are integer cents; users type decimals. */

export const MAX_CENTS = 100_000_000;

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Formats integer cents as en-US USD, e.g. 123450 -> "$1,234.50". */
export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

export type AmountParse = { ok: true; cents: number } | { ok: false; message: string };

/**
 * Parses a user-typed decimal ("12", "12.5", "12.50", ".5") into integer cents using
 * string arithmetic only (no floating point), allowing at most two decimals.
 */
export function parseAmountToCents(input: string): AmountParse {
  const raw = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (raw === '') return { ok: false, message: 'Amount is required' };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(raw)) {
    return { ok: false, message: 'Enter a valid amount, e.g. 12.50' };
  }
  const [whole = '', frac = ''] = raw.split('.');
  if (frac.length > 2) return { ok: false, message: 'Use at most 2 decimal places' };
  const wholeDigits = whole.replace(/^0+(?=\d)/, '') || '0';
  if (wholeDigits.length > 9) return { ok: false, message: 'Amount is too large' };
  const cents = Number(wholeDigits) * 100 + Number(frac.padEnd(2, '0') || '0');
  if (cents < 1) return { ok: false, message: 'Amount must be greater than 0' };
  if (cents > MAX_CENTS) return { ok: false, message: 'Amount must be at most $1,000,000.00' };
  return { ok: true, cents };
}

/** Converts integer cents to an editable decimal string ("1250" -> "12.50"). */
export function centsToInput(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}
