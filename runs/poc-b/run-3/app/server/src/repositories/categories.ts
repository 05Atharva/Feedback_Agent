import type { DatabaseSync } from 'node:sqlite';
import type { Category, EntryType } from '../models.ts';

interface CategoryRow {
  id: number;
  name: string;
  type: string;
  color: string;
  created_at: string;
  updated_at: string;
}

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  type: r.type as EntryType,
  color: r.color,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const COLUMNS = 'id, name, type, color, created_at, updated_at';

export const nameKey = (name: string): string => name.trim().toLowerCase();

export class CategoryRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  list(type?: EntryType): Category[] {
    const rows = type
      ? this.db.prepare(`SELECT ${COLUMNS} FROM categories WHERE type = ? ORDER BY name_key, id`).all(type)
      : this.db.prepare(`SELECT ${COLUMNS} FROM categories ORDER BY name_key, id`).all();
    return (rows as unknown as CategoryRow[]).map(toCategory);
  }

  find(id: number): Category | undefined {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM categories WHERE id = ?`).get(id) as unknown as
      | CategoryRow
      | undefined;
    return row ? toCategory(row) : undefined;
  }

  /** Finds a category of the given type whose name matches case-insensitively, optionally ignoring one id. */
  findByName(type: EntryType, name: string, excludeId?: number): Category | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM categories WHERE type = ? AND name_key = ? AND id <> ?`)
      .get(type, nameKey(name), excludeId ?? 0) as unknown as CategoryRow | undefined;
    return row ? toCategory(row) : undefined;
  }

  create(input: { name: string; type: EntryType; color: string }): Category {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        'INSERT INTO categories (name, name_key, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(input.name, nameKey(input.name), input.type, input.color, now, now);
    return this.find(Number(result.lastInsertRowid)) as Category;
  }

  update(id: number, patch: { name?: string; color?: string }): Category {
    const current = this.find(id) as Category;
    const name = patch.name ?? current.name;
    const color = patch.color ?? current.color;
    this.db
      .prepare('UPDATE categories SET name = ?, name_key = ?, color = ?, updated_at = ? WHERE id = ?')
      .run(name, nameKey(name), color, new Date().toISOString(), id);
    return this.find(id) as Category;
  }

  /** Number of transactions and budgets referencing the category. */
  usage(id: number): { transactions: number; budgets: number } {
    const t = this.db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?').get(id) as unknown as {
      n: number;
    };
    const b = this.db.prepare('SELECT COUNT(*) AS n FROM budgets WHERE category_id = ?').get(id) as unknown as {
      n: number;
    };
    return { transactions: t.n, budgets: b.n };
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }
}
