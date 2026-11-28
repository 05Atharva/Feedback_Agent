import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The server package directory (the parent of both `src/` and `dist/`). */
export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const CLIENT_DIST_DIR = path.resolve(SERVER_DIR, '..', 'client', 'dist');

export const DEFAULT_DB_PATH = './data/ledgerly.db';

/** Resolves DB_PATH relative to the server package directory; `:memory:` is passed through. */
export function resolveDbPath(value: string | undefined = process.env.DB_PATH): string {
  const raw = value && value.trim() !== '' ? value.trim() : DEFAULT_DB_PATH;
  if (raw === ':memory:') return raw;
  return path.resolve(SERVER_DIR, raw);
}

export function resolvePort(value: string | undefined = process.env.PORT): number {
  if (value === undefined || value.trim() === '') return 4000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${value}`);
  }
  return port;
}
