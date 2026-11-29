import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { applySchema } from './schema.js';

/**
 * Opens (creating if needed) a SQLite database, enables foreign keys and
 * ensures the schema exists. Never inserts data. `:memory:` is supported.
 */
export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  // SQLite's LOWER/LIKE only fold ASCII; this gives full Unicode lower-casing.
  db.function('js_lower', { deterministic: true }, (value) =>
    value === null || value === undefined ? null : String(value).toLowerCase(),
  );
  applySchema(db);
  return db;
}

/** Runs `fn` inside a transaction; rolls back if it throws. */
export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
