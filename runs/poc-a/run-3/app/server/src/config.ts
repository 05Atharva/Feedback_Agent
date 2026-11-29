import path from 'node:path';

/** Absolute path of the `server/` directory (works from `src/` and `dist/`). */
export const SERVER_DIR = path.resolve(import.meta.dirname, '..');

export interface Config {
  port: number;
  dbPath: string;
  clientDist: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawPort = env.PORT?.trim();
  let port = 4000;
  if (rawPort) {
    port = Number(rawPort);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new Error(`Invalid PORT: ${rawPort}`);
    }
  }
  const rawDb = env.DB_PATH?.trim();
  const dbPath = !rawDb
    ? path.join(SERVER_DIR, 'data', 'ledgerly.db')
    : rawDb === ':memory:'
      ? rawDb
      : path.resolve(process.cwd(), rawDb);
  const clientDist = env.CLIENT_DIST?.trim()
    ? path.resolve(process.cwd(), env.CLIENT_DIST.trim())
    : path.resolve(SERVER_DIR, '../client/dist');
  return { port, dbPath, clientDist };
}
