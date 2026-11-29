export const MAX_CENTS = 100_000_000;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Formats integer cents as en-US USD, e.g. 123450 -> "$1,234.50". */
export function formatCents(cents: number): string {
  return usd.format(cents / 100);
}

/** Compact axis label, e.g. 123450 -> "$1.2K". */
export function formatCompactCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 100);
}

/** Converts integer cents to a plain decimal string, e.g. 1250 -> "12.50". */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

/**
 * Parses a user-entered decimal ("12.5", "12.50", ".5", "1,234.50") into integer cents
 * using string arithmetic only (no float rounding). Returns null when malformed.
 */
export function decimalToCents(input: string): number | null {
  const text = input.trim().replace(/,/g, "");
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(text)) return null;
  const [whole = "0", frac = ""] = text.split(".");
  if (whole.length > 12) return null;
  const cents = Number(whole || "0") * 100 + Number(frac.padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) ? cents : null;
}
