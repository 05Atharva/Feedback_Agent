const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Formats integer cents as en-US USD, e.g. 123450 -> "$1,234.50". */
export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

export type AmountParse = { ok: true; cents: number } | { ok: false; error: string };

export const MAX_CENTS = 100_000_000;

/** Parses a user-entered decimal amount ("12.5", "1,234.50") into integer cents. */
export function parseAmount(input: string): AmountParse {
  const raw = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (raw === '') return { ok: false, error: 'Amount is required' };
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(raw)) return { ok: false, error: 'Enter a valid amount, e.g. 12.50' };
  const [whole = '0', frac = ''] = raw.split('.');
  if (frac.length > 2) return { ok: false, error: 'Use at most 2 decimal places' };
  const cents = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0') || '0');
  if (!Number.isFinite(cents) || cents <= 0) return { ok: false, error: 'Amount must be greater than 0' };
  if (cents > MAX_CENTS) return { ok: false, error: 'Amount must be at most $1,000,000.00' };
  return { ok: true, cents };
}

/** Converts cents to an editable decimal string ("1250" -> "12.50"). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
