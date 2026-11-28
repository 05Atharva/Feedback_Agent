export const MAX_CENTS = 100_000_000;

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Formats integer cents as en-US USD, e.g. 123450 -> "$1,234.50". */
export function formatCents(cents: number): string {
  // Divide by 100 only for display; the value itself is always an integer.
  return usd.format(cents / 100);
}

export function formatCompactCents(cents: number): string {
  return usdCompact.format(cents / 100);
}

/** Integer cents to a plain decimal string for form fields, e.g. 1250 -> "12.50". */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export type AmountResult = { ok: true; cents: number } | { ok: false; error: string };

/**
 * Parses a user-typed decimal amount into integer cents using string
 * arithmetic only (never `* 100`), so there are no floating point errors.
 */
export function parseAmount(input: string, label = 'Amount'): AmountResult {
  let text = input.trim().replace(/^\$/, '').trim();
  if (text === '') return { ok: false, error: `${label} is required` };

  if (text.includes(',')) {
    if (!/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) {
      return { ok: false, error: `Enter ${label.toLowerCase()} as a number, like 12.50` };
    }
    text = text.replace(/,/g, '');
  }

  const match = /^(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (match[1] === '' && (match[2] ?? '') === '')) {
    return { ok: false, error: `Enter ${label.toLowerCase()} as a number, like 12.50` };
  }
  const whole = match[1] ?? '';
  const frac = match[2] ?? '';
  if (frac.length > 2) {
    return { ok: false, error: `${label} can have at most 2 decimal places` };
  }
  if (whole.length > 12) {
    return { ok: false, error: `${label} can't exceed ${formatCents(MAX_CENTS)}` };
  }
  const cents = Number(whole === '' ? '0' : whole) * 100 + Number(frac.padEnd(2, '0'));
  if (cents < 1) return { ok: false, error: `${label} must be greater than 0` };
  if (cents > MAX_CENTS) {
    return { ok: false, error: `${label} can't exceed ${formatCents(MAX_CENTS)}` };
  }
  return { ok: true, cents };
}
