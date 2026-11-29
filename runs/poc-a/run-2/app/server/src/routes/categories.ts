import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { ApiError, notFound } from '../errors.js';
import { CategoryRepository } from '../repositories/categories.js';
import { Issues, parseId, queryString, type Input } from '../validation/primitives.js';
import { validateCategoryCreate, validateCategoryPatch } from '../validation/category.js';
import type { EntryType } from '../types.js';

export function categoriesRouter(db: DatabaseSync): Router {
  const repo = new CategoryRepository(db);
  const router = Router();

  function load(rawId: string | undefined) {
    const id = parseId(rawId);
    const category = id === null ? undefined : repo.get(id);
    if (!category) throw notFound('Category');
    return category;
  }

  router.get('/', (req, res) => {
    const issues = new Issues();
    const type = queryString(issues, req.query as Input, 'type');
    if (type !== undefined && type !== 'expense' && type !== 'income') {
      issues.add('type', 'must be "expense" or "income"');
    }
    issues.throwIfAny('Invalid query parameters');
    res.json(repo.list(type as EntryType | undefined));
  });

  router.post('/', (req, res) => {
    const input = validateCategoryCreate(req.body);
    res.status(201).json(repo.create(input));
  });

  router.get('/:id', (req, res) => {
    res.json(load(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    const current = load(req.params.id);
    const input = validateCategoryPatch(req.body, current);
    res.json(repo.update(current, input));
  });

  router.delete('/:id', (req, res) => {
    const category = load(req.params.id);
    if (repo.isInUse(category.id)) {
      throw new ApiError(
        409,
        'CATEGORY_IN_USE',
        `Category "${category.name}" is used by transactions or budgets and cannot be deleted`,
      );
    }
    repo.delete(category.id);
    res.status(204).end();
  });

  return router;
}
