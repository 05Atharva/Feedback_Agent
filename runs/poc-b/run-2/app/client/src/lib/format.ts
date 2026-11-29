const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Formats integer cents as en-US USD, e.g. 123450 -> "$1,234.50". */
export function formatCents(cents: number): string {
  return currency.format(cents / 100);
}

export const MAX_CENTS = 100_000_000;

export type AmountParse = { ok: true; cents: number } | { ok: false; error: string };

/** Parses a user-typed decimal amount ("12.50", "1,234.5", "$9") into integer cents without float math. */
export function parseAmount(input: string): AmountParse {
  const raw = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (raw === '') return { ok: false, error: 'Amount is required' };
  if (!/^\d*\.?\d*$/.test(raw) || raw === '.') return { ok: false, error: 'Enter a valid amount, e.g. 12.50' };
  const [whole = '', frac = ''] = raw.split('.');
  if (frac.length > 2) return { ok: false, error: 'Amount can have at most 2 decimal places' };
  const cents = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0') || '0');
  if (!Number.isSafeInteger(cents) || cents < 1) return { ok: false, error: 'Amount must be greater than 0' };
  if (cents > MAX_CENTS) return { ok: false, error: 'Amount cannot exceed 1,000,000.00' };
  return { ok: true, cents };
}

/** Cents to a plain editable decimal string ("1234.50"). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentMonth(now = new Date()): string {
  return todayISO(now).slice(0, 7);
}

export function isValidMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

const monthLong = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const dayFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function monthLabel(month: string, short = false): string {
  if (!isValidMonth(month)) return month;
  const d = new Date(`${month}-01T00:00:00Z`);
  return (short ? monthShort : monthLong).format(d);
}

export function formatDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : dayFmt.format(d);
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
