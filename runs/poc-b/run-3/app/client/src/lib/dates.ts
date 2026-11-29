/** Date helpers working on YYYY-MM-DD / YYYY-MM strings in local time. */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function todayISO(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentMonth(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}`;
}

export function isValidMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isValidDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Adds (or subtracts) whole months to a YYYY-MM string. */
export function shiftMonth(month: string, delta: number): string {
  const [y = 0, m = 1] = month.split('-').map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${pad(Math.floor(idx / 12), 4)}-${pad((idx % 12) + 1)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "2026-03" -> "Mar" (or "Mar 2026" with withYear; full names with long). */
export function formatMonth(month: string, opts: { withYear?: boolean; long?: boolean } = {}): string {
  const [y, m] = month.split('-');
  const name = (opts.long ? MONTHS_LONG : MONTHS)[Number(m) - 1] ?? month;
  return opts.withYear ? `${name} ${y}` : name;
}

/** "2026-03-05" -> "Mar 5, 2026" (no timezone conversion). */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-');
  const name = MONTHS[Number(m) - 1];
  if (!name || !d) return date;
  return `${name} ${Number(d)}, ${y}`;
}
