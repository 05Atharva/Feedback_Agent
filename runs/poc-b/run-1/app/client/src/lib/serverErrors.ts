import { ApiError } from '../api/client';

/** Maps server field names onto form field names and returns field errors. */
export function mapServerErrors<K extends string>(
  err: unknown,
  fieldMap: Record<string, K>,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (err instanceof ApiError) {
    for (const d of err.details) {
      const key = fieldMap[d.field];
      if (key && !out[key]) out[key] = d.message;
    }
  }
  return out;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
