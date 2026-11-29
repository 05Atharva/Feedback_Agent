import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

// Loaded through require so bundlers/test runners do not try to resolve the 'node:sqlite' builtin.
const { DatabaseSync } = createRequire(__filename)('node:sqlite') as typeof import('node:sqlite');

export type Db = DatabaseSyncType;

export const SERVER_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_DB_PATH = path.join(SERVER_ROOT, 'data', 'ledgerly.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('expense','income')),
  color      TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_categories_type_name ON categories (type, name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS transactions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  type         TEXT NOT NULL CHECK (type IN ('expense','income')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000),
  category_id  INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  date         TEXT NOT NULL,
  description  TEXT NOT NULL,
  notes        TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_transactions_date ON transactions (date);
CREATE INDEX IF NOT EXISTS ix_transactions_category ON transactions (category_id);

CREATE TABLE IF NOT EXISTS budgets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  month       TEXT NOT NULL,
  limit_cents INTEGER NOT NULL CHECK (limit_cents BETWEEN 1 AND 100000000),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (category_id, month)
);
`;

/** Opens (creating if needed) the database, enables foreign keys and applies the schema. */
export function openDatabase(file: string = DEFAULT_DB_PATH): Db {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec(SCHEMA);
  return db;
}

/** Resolves DB_PATH: unset -> server/data/ledgerly.db, otherwise relative to the current directory. */
export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.DB_PATH?.trim();
  if (!raw) return DEFAULT_DB_PATH;
  return raw === ':memory:' ? raw : path.resolve(raw);
}

export const nowIso = (): string => new Date().toISOString();
