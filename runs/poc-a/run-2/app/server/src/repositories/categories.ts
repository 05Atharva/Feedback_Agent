import type { DatabaseSync } from 'node:sqlite';
import { conflict } from '../errors.js';
import { insertedId, isUniqueViolation } from '../db/sql.js';
import type { Category, EntryType } from '../types.js';

const COLUMNS = 'id, name, type, color, createdAt, updatedAt';

function byName(a: Category, b: Category): number {
  const an = a.name.toLowerCase();
  const bn = b.name.toLowerCase();
  if (an < bn) return -1;
  if (an > bn) return 1;
  return a.id - b.id;
}

export class CategoryRepository {
  constructor(private readonly db: DatabaseSync) {}

  list(type?: EntryType): Category[] {
    const rows = (
      type
        ? this.db.prepare(`SELECT ${COLUMNS} FROM categories WHERE type = ?`).all(type)
        : this.db.prepare(`SELECT ${COLUMNS} FROM categories`).all()
    ) as unknown as Category[];
    return rows.sort(byName);
  }

  get(id: number): Category | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM categories WHERE id = ?`).get(id) as
      | Category
      | undefined;
  }

  /** Case-insensitive (Unicode-aware) name clash check within a type. */
  nameTaken(type: EntryType, name: string, excludeId?: number): boolean {
    const wanted = name.toLowerCase();
    const rows = this.db.prepare('SELECT id, name FROM categories WHERE type = ?').all(type) as unknown as {
      id: number;
      name: string;
    }[];
    return rows.some((r) => r.id !== excludeId && r.name.toLowerCase() === wanted);
  }

  create(input: { name: string; type: EntryType; color: string }): Category {
    if (this.nameTaken(input.type, input.name)) throw this.duplicate(input.name);
    const now = new Date().toISOString();
    try {
      const result = this.db
        .prepare(
          'INSERT INTO categories (name, type, color, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)',
        )
        .run(input.name, input.type, input.color, now, now);
      return this.get(insertedId(result)) as Category;
    } catch (err) {
      if (isUniqueViolation(err)) throw this.duplicate(input.name);
      throw err;
    }
  }

  update(current: Category, input: { name: string; color: string }): Category {
    if (this.nameTaken(current.type, input.name, current.id)) throw this.duplicate(input.name);
    try {
      this.db
        .prepare('UPDATE categories SET name = ?, color = ?, updatedAt = ? WHERE id = ?')
        .run(input.name, input.color, new Date().toISOString(), current.id);
    } catch (err) {
      if (isUniqueViolation(err)) throw this.duplicate(input.name);
      throw err;
    }
    return this.get(current.id) as Category;
  }

  isInUse(id: number): boolean {
    const row = this.db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM transactions WHERE categoryId = ?)
              + (SELECT COUNT(*) FROM budgets WHERE categoryId = ?) AS n`,
      )
      .get(id, id) as unknown as { n: number };
    return row.n > 0;
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }

  private duplicate(name: string) {
    return conflict(`A category named "${name}" already exists for this type`);
  }
}
