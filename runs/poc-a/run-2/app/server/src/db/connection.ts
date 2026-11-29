import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schema.js';

/** Absolute path of the server package directory (works from src/ and dist/). */
export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_DB_PATH = path.join(SERVER_DIR, 'data', 'ledgerly.db');

/** Resolves DB_PATH: unset -> default under server/, explicit relative -> relative to cwd. */
export function resolveDbPath(envValue: string | undefined): string {
  if (!envValue || envValue.trim() === '') return DEFAULT_DB_PATH;
  if (envValue === ':memory:') return envValue;
  return path.resolve(envValue);
}

/** Opens (creating if needed) a database with foreign keys on and the schema applied. */
export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  return db;
}
