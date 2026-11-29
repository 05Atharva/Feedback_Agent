import { Db, nowIso } from '../db.js';
import { Category, CategoryType } from '../types.js';

interface CategoryRow {
  id: number;
  name: string;
  type: CategoryType;
  color: string;
  created_at: string;
  updated_at: string;
}

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  type: r.type,
  color: r.color,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function createCategoryRepository(db: Db) {
  const SELECT = 'SELECT id, name, type, color, created_at, updated_at FROM categories';

  function list(type?: CategoryType): Category[] {
    const order = 'ORDER BY name COLLATE NOCASE ASC, id ASC';
    const rows = (
      type
        ? db.prepare(`${SELECT} WHERE type = ? ${order}`).all(type)
        : db.prepare(`${SELECT} ${order}`).all()
    ) as unknown as CategoryRow[];
    return rows.map(toCategory);
  }

  function getById(id: number): Category | undefined {
    const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as unknown as CategoryRow | undefined;
    return row ? toCategory(row) : undefined;
  }

  /** Case-insensitive (Unicode-aware) name check within one type. */
  function nameExists(type: CategoryType, name: string, excludeId?: number): boolean {
    const wanted = name.toLowerCase();
    const rows = db.prepare('SELECT id, name FROM categories WHERE type = ?').all(type) as unknown as {
      id: number;
      name: string;
    }[];
    return rows.some((r) => r.id !== excludeId && r.name.toLowerCase() === wanted);
  }

  function create(input: { name: string; type: CategoryType; color: string }): Category {
    const now = nowIso();
    const result = db
      .prepare(
        'INSERT INTO categories (name, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(input.name, input.type, input.color, now, now);
    return getById(Number(result.lastInsertRowid))!;
  }

  function update(id: number, patch: { name?: string; color?: string }): Category {
    const current = getById(id)!;
    db.prepare('UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?').run(
      patch.name ?? current.name,
      patch.color ?? current.color,
      nowIso(),
      id,
    );
    return getById(id)!;
  }

  function isInUse(id: number): boolean {
    const row = db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM transactions WHERE category_id = ?) +
                (SELECT COUNT(*) FROM budgets WHERE category_id = ?) AS n`,
      )
      .get(id, id) as unknown as { n: number };
    return row.n > 0;
  }

  function remove(id: number): void {
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }

  return { list, getById, nameExists, create, update, isInUse, remove };
}

export type CategoryRepository = ReturnType<typeof createCategoryRepository>;
