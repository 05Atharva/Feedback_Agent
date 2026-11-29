import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { categoryInUse, conflict, notFound } from '../errors.js';
import {
  categoryNameTaken,
  categoryReferences,
  deleteCategory,
  getCategory,
  insertCategory,
  listCategories,
  updateCategory,
} from '../repositories/categories.js';
import { Issues, parseId } from '../validation/common.js';
import { queryCategoryType } from '../validation/query.js';
import { validateCategoryCreate, validateCategoryPatch } from '../validation/category.js';
import { isUniqueViolation } from '../middleware/error.js';

function article(type: string): string {
  return type === "expense" ? 'An expense' : 'An income';
}

export function categoriesRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const issues = new Issues();
    const type = queryCategoryType(req.query.type, issues);
    issues.throwIfAny('Invalid query parameters');
    res.json(listCategories(db, type));
  });

  router.post('/', (req, res) => {
    const input = validateCategoryCreate(req.body);
    if (categoryNameTaken(db, input.type, input.name)) {
      throw conflict(`${article(input.type)} category named "${input.name}" already exists`);
    }
    try {
      res.status(201).json(insertCategory(db, input));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`${article(input.type)} category named "${input.name}" already exists`);
      throw err;
    }
  });

  router.get('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const category = id === null ? undefined : getCategory(db, id);
    if (!category) throw notFound('Category');
    res.json(category);
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const current = id === null ? undefined : getCategory(db, id);
    if (id === null || !current) throw notFound('Category');
    const patch = validateCategoryPatch(req.body, current.type);
    if (patch.name !== undefined && categoryNameTaken(db, current.type, patch.name, id)) {
      throw conflict(`${article(current.type)} category named "${patch.name}" already exists`);
    }
    try {
      res.json(updateCategory(db, id, patch));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(`${article(current.type)} category named "${patch.name}" already exists`);
      throw err;
    }
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !getCategory(db, id)) throw notFound('Category');
    const refs = categoryReferences(db, id);
    if (refs.transactions > 0 || refs.budgets > 0) {
      const parts: string[] = [];
      if (refs.transactions > 0) parts.push(`${refs.transactions} transaction${refs.transactions === 1 ? '' : 's'}`);
      if (refs.budgets > 0) parts.push(`${refs.budgets} budget${refs.budgets === 1 ? '' : 's'}`);
      throw categoryInUse(`Category is in use by ${parts.join(' and ')} and cannot be deleted`);
    }
    deleteCategory(db, id);
    res.status(204).end();
  });

  return router;
}
