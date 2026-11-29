const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Format integer cents as en-US USD, e.g. 123450 -> "$1,234.50", -500 -> "-$5.00". */
export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

const PLAIN = /^\d+(\.\d{1,2})?$/;
const LEADING_DOT = /^\.\d{1,2}$/;
const GROUPED = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/;

/**
 * Parse a user-typed decimal amount ("12.50", "$1,234.5", ".5") into integer cents.
 * Returns null when the text is not a valid non-negative amount with at most 2 decimals.
 */
export function parseAmountToCents(input: string): number | null {
  let text = input.trim();
  if (text.startsWith('$')) text = text.slice(1).trim();
  if (!(PLAIN.test(text) || LEADING_DOT.test(text) || GROUPED.test(text))) return null;
  text = text.replace(/,/g, '');
  const [whole = '0', frac = ''] = text.split('.');
  const cents = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0') || '0');
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Cents -> editable decimal string, e.g. 1250 -> "12.50". */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export const MAX_CENTS = 100_000_000;
