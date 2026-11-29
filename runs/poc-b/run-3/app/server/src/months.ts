/** Returns the first and last day (YYYY-MM-DD) of a YYYY-MM month. Lexicographic compare works for dates. */
export function monthBounds(month: string): { start: string; end: string } {
  return { start: `${month}-01`, end: `${month}-31` };
}

/** `count` consecutive months ending at `end` (inclusive), oldest first. */
export function monthRange(end: string, count: number): string[] {
  const [yearStr, monthStr] = end.split('-');
  const endIndex = Number(yearStr) * 12 + (Number(monthStr) - 1);
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const index = endIndex - i;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    months.push(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`);
  }
  return months;
}

export function percentUsed(spentCents: number, limitCents: number): number {
  return Math.round((spentCents * 1000) / limitCents) / 10;
}
