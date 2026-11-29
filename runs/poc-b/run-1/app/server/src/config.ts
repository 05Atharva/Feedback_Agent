import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the `server/` folder (same from `src/` and from `dist/`). */
export const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Built SPA produced by the client workspace. */
export const defaultClientDist = resolve(serverDir, '..', 'client', 'dist');

export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.DB_PATH?.trim();
  if (!configured) return resolve(serverDir, 'data', 'ledgerly.db');
  return configured === ':memory:' ? configured : resolve(configured);
}

export function resolvePort(env: NodeJS.ProcessEnv = process.env): number {
  const port = Number(env.PORT);
  return Number.isInteger(port) && port >= 0 && port <= 65535 && env.PORT !== '' ? port : 4000;
}
