import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the server package directory (works for src/ and dist/). */
export const serverDir = fileURLToPath(new URL('..', import.meta.url));

/** Where the built SPA lives: <app>/client/dist. */
export const defaultClientDist = path.resolve(serverDir, '..', 'client', 'dist');

export interface Config {
  port: number;
  dbPath: string;
  clientDist: string;
}

export function resolveDbPath(raw: string | undefined): string {
  const value = raw && raw.trim() !== '' ? raw.trim() : './data/ledgerly.db';
  if (value === ':memory:') return value;
  return path.resolve(serverDir, value);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawPort = env.PORT?.trim();
  let port = 4000;
  if (rawPort) {
    if (!/^\d+$/.test(rawPort) || Number(rawPort) > 65535) {
      throw new Error(`Invalid PORT: ${rawPort}`);
    }
    port = Number(rawPort);
  }
  return { port, dbPath: resolveDbPath(env.DB_PATH), clientDist: defaultClientDist };
}

export function ensureParentDir(dbPath: string): void {
  if (dbPath === ':memory:') return;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}
