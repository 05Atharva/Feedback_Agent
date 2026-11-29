import type { Db } from '../db.js';
import type { Category, TxType } from '../types.js';

const COLUMNS = 'id, name, type, color, created_at AS createdAt, updated_at AS updatedAt';

export function listCategories(db: Db, type?: TxType): Category[] {
  const where = type ? 'WHERE type = ?' : '';
  const params = type ? [type] : [];
  return db
    .prepare(`SELECT ${COLUMNS} FROM categories ${where} ORDER BY lower(name), id`)
    .all(...params) as unknown as Category[];
}

export function getCategory(db: Db, id: number): Category | undefined {
  return db.prepare(`SELECT ${COLUMNS} FROM categories WHERE id = ?`).get(id) as unknown as Category | undefined;
}

/** Finds a category of the given type whose name matches case-insensitively (Unicode aware). */
export function findCategoryByName(db: Db, type: TxType, name: string, excludeId?: number): Category | undefined {
  const wanted = name.toLowerCase();
  return listCategories(db, type).find((c) => c.id !== excludeId && c.name.toLowerCase() === wanted);
}

export function insertCategory(db: Db, input: { name: string; type: TxType; color: string }): Category {
  const now = new Date().toISOString();
  const result = db
    .prepare('INSERT INTO categories (name, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run(input.name, input.type, input.color, now, now);
  return getCategory(db, Number(result.lastInsertRowid)) as Category;
}

export function updateCategory(db: Db, id: number, changes: { name?: string; color?: string }): Category {
  const current = getCategory(db, id) as Category;
  db.prepare('UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?').run(
    changes.name ?? current.name,
    changes.color ?? current.color,
    new Date().toISOString(),
    id,
  );
  return getCategory(db, id) as Category;
}

export function deleteCategory(db: Db, id: number): void {
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

export function categoryUsage(db: Db, id: number): { transactions: number; budgets: number } {
  const t = db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?').get(id) as unknown as { n: number };
  const b = db.prepare('SELECT COUNT(*) AS n FROM budgets WHERE category_id = ?').get(id) as unknown as { n: number };
  return { transactions: t.n, budgets: b.n };
}
