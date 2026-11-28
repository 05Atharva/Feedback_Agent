import type { ExportRow } from '../repositories/transactions.js';

export const CSV_HEADER = 'id,date,type,category,description,amount,notes';

/** RFC 4180 field quoting: wrap in quotes when it holds a comma, quote or line break. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function formatCents(cents: number): string {
  const abs = Math.abs(cents);
  const text = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return cents < 0 ? `-${text}` : text;
}

export function transactionsToCsv(rows: ExportRow[]): string {
  const lines = rows.map((r) =>
    [
      String(r.id),
      r.date,
      r.type,
      csvField(r.categoryName),
      csvField(r.description),
      formatCents(r.amountCents),
      csvField(r.notes ?? ''),
    ].join(','),
  );
  return [CSV_HEADER, ...lines].map((l) => `${l}\r\n`).join('');
}
