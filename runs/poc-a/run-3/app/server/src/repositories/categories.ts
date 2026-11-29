import type { DatabaseSync } from 'node:sqlite';
import { compareByName, type CategoryType } from '../validation/common.js';

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  color: string;
  createdAt: string;
  updatedAt: string;
}

interface CategoryRow {
  id: number;
  name: string;
  type: CategoryType;
  color: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, name, type, color, created_at, updated_at';

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** All categories sorted by case-insensitive name, then id. */
export function listCategories(db: DatabaseSync, type?: CategoryType): Category[] {
  const rows =
    type === undefined
      ? (db.prepare(`SELECT ${COLUMNS} FROM categories`).all() as unknown as CategoryRow[])
      : (db.prepare(`SELECT ${COLUMNS} FROM categories WHERE type = ?`).all(type) as unknown as CategoryRow[]);
  return rows.map(toCategory).sort(compareByName);
}

export function getCategory(db: DatabaseSync, id: number): Category | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM categories WHERE id = ?`).get(id) as unknown as
    | CategoryRow
    | undefined;
  return row ? toCategory(row) : undefined;
}

/** True when another category of the same type already has this name (case-insensitive). */
export function categoryNameTaken(db: DatabaseSync, type: CategoryType, name: string, excludeId?: number): boolean {
  const rows = db.prepare('SELECT id, name FROM categories WHERE type = ?').all(type) as unknown as {
    id: number;
    name: string;
  }[];
  const wanted = name.toLowerCase();
  return rows.some((r) => r.id !== excludeId && r.name.toLowerCase() === wanted);
}

export function insertCategory(
  db: DatabaseSync,
  input: { name: string; type: CategoryType; color: string },
): Category {
  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO categories (name, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(input.name, input.type, input.color, now, now);
  return getCategory(db, Number(result.lastInsertRowid)) as Category;
}

export function updateCategory(
  db: DatabaseSync,
  id: number,
  patch: { name?: string; color?: string },
): Category | undefined {
  const current = getCategory(db, id);
  if (!current) return undefined;
  const name = patch.name ?? current.name;
  const color = patch.color ?? current.color;
  if (name === current.name && color === current.color) return current;
  db.prepare('UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?').run(
    name,
    color,
    new Date().toISOString(),
    id,
  );
  return getCategory(db, id);
}

export function categoryReferences(db: DatabaseSync, id: number): { transactions: number; budgets: number } {
  const t = db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?').get(id) as unknown as {
    n: number;
  };
  const b = db.prepare('SELECT COUNT(*) AS n FROM budgets WHERE category_id = ?').get(id) as unknown as { n: number };
  return { transactions: t.n, budgets: b.n };
}

export function deleteCategory(db: DatabaseSync, id: number): boolean {
  return Number(db.prepare('DELETE FROM categories WHERE id = ?').run(id).changes) > 0;
}
