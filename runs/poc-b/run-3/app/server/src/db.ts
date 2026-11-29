import { DatabaseSync } from 'node:sqlite';
import { ensureParentDir } from './config.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  color       TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (type, name_key)
);

CREATE TABLE IF NOT EXISTS transactions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  type          TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  amount_cents  INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000),
  category_id   INTEGER NOT NULL REFERENCES categories (id),
  date          TEXT NOT NULL,
  description   TEXT NOT NULL,
  notes         TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (date);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions (category_id);

CREATE TABLE IF NOT EXISTS budgets (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id  INTEGER NOT NULL REFERENCES categories (id),
  month        TEXT NOT NULL,
  limit_cents  INTEGER NOT NULL CHECK (limit_cents BETWEEN 1 AND 100000000),
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  UNIQUE (category_id, month)
);
CREATE INDEX IF NOT EXISTS idx_budgets_month ON budgets (month);
`;

/** Opens (creating if needed) the database, enables foreign keys and ensures the schema. Never seeds. */
export function openDatabase(dbPath: string): DatabaseSync {
  ensureParentDir(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  // Unicode-aware lower-casing for case-insensitive search (SQLite's lower() is ASCII only).
  db.function('js_lower', { deterministic: true }, (value) =>
    value === null || value === undefined ? null : String(value).toLowerCase(),
  );
  db.exec(SCHEMA);
  return db;
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}

export function isForeignKeyViolation(err: unknown): boolean {
  return err instanceof Error && /FOREIGN KEY constraint failed/i.test(err.message);
}
