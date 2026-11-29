import type { Db } from '../db';
import { nowIso } from '../db';
import type { Category, TxType } from '../types';

interface Row {
  id: number;
  name: string;
  type: TxType;
  color: string;
  created_at: string;
  updated_at: string;
}

const toCategory = (r: Row): Category => ({
  id: r.id,
  name: r.name,
  type: r.type,
  color: r.color,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export class CategoryRepository {
  constructor(private readonly db: Db) {}

  list(type?: TxType): Category[] {
    const sql = `SELECT * FROM categories ${type ? 'WHERE type = ?' : ''}
                 ORDER BY name COLLATE NOCASE ASC, id ASC`;
    const rows = (type
      ? this.db.prepare(sql).all(type)
      : this.db.prepare(sql).all()) as unknown as Row[];
    return rows.map(toCategory);
  }

  get(id: number): Category | undefined {
    const row = this.db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as unknown as
      Row | undefined;
    return row ? toCategory(row) : undefined;
  }

  /** Finds a category of the same type whose name matches case-insensitively. */
  findByName(type: TxType, name: string): Category | undefined {
    const wanted = name.toLowerCase();
    const rows = this.db
      .prepare('SELECT * FROM categories WHERE type = ?')
      .all(type) as unknown as Row[];
    const hit = rows.find((r) => r.name.toLowerCase() === wanted);
    return hit ? toCategory(hit) : undefined;
  }

  create(input: { name: string; type: TxType; color: string }): Category {
    const ts = nowIso();
    const res = this.db
      .prepare(
        'INSERT INTO categories (name, type, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(input.name, input.type, input.color, ts, ts);
    return this.get(Number(res.lastInsertRowid)) as Category;
  }

  update(id: number, patch: { name?: string; color?: string }): Category | undefined {
    const current = this.get(id);
    if (!current) return undefined;
    this.db
      .prepare('UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?')
      .run(patch.name ?? current.name, patch.color ?? current.color, nowIso(), id);
    return this.get(id);
  }

  isInUse(id: number): boolean {
    const row = this.db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM transactions WHERE category_id = ?) +
                (SELECT COUNT(*) FROM budgets WHERE category_id = ?) AS n`,
      )
      .get(id, id) as unknown as { n: number };
    return row.n > 0;
  }

  delete(id: number): boolean {
    return Number(this.db.prepare('DELETE FROM categories WHERE id = ?').run(id).changes) > 0;
  }
}
