import type { ExportRow } from './repositories/transactions.js';

export const CSV_HEADER = 'id,date,type,category,description,amount,notes';

/** RFC 4180: quote fields containing comma, double quote, CR or LF; double embedded quotes. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Formats integer cents as a decimal string with exactly two places (1250 -> "12.50"). */
export function formatAmount(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export function buildCsv(rows: ExportRow[]): string {
  const lines = [CSV_HEADER];
  for (const r of rows) {
    lines.push(
      [
        String(r.id),
        r.date,
        r.type,
        csvField(r.category),
        csvField(r.description),
        formatAmount(r.amountCents),
        csvField(r.notes ?? ''),
      ].join(','),
    );
  }
  return lines.join('\r\n') + '\r\n';
}
