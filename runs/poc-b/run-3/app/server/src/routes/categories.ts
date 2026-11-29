import { Router } from 'express';
import { isUniqueViolation } from '../db.ts';
import { categoryInUse, conflict, notFound } from '../errors.ts';
import type { Repositories } from '../repositories/index.ts';
import { parseIdParam } from '../validation/common.ts';
import {
  validateCategoryCreate,
  validateCategoryListQuery,
  validateCategoryPatch,
} from '../validation/categories.ts';

function duplicateMessage(type: string, name: string): string {
  return `An ${type} category named "${name}" already exists`;
}

export function categoriesRouter({ categories }: Repositories): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const { type } = validateCategoryListQuery(req.query);
    res.json(categories.list(type));
  });

  router.post('/', (req, res) => {
    const input = validateCategoryCreate(req.body);
    if (categories.findByName(input.type, input.name)) {
      throw conflict(duplicateMessage(input.type, input.name));
    }
    try {
      res.status(201).json(categories.create(input));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(duplicateMessage(input.type, input.name));
      throw err;
    }
  });

  router.get('/:id', (req, res) => {
    const category = categories.find(parseIdParam(req.params.id, 'Category'));
    if (!category) throw notFound('Category');
    res.json(category);
  });

  router.patch('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Category');
    const current = categories.find(id);
    if (!current) throw notFound('Category');
    const patch = validateCategoryPatch(req.body, current);
    if (patch.name !== undefined && categories.findByName(current.type, patch.name, id)) {
      throw conflict(duplicateMessage(current.type, patch.name ?? current.name));
    }
    try {
      res.json(categories.update(id, patch));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict(duplicateMessage(current.type, patch.name ?? current.name));
      throw err;
    }
  });

  router.delete('/:id', (req, res) => {
    const id = parseIdParam(req.params.id, 'Category');
    const current = categories.find(id);
    if (!current) throw notFound('Category');
    const usage = categories.usage(id);
    if (usage.transactions > 0 || usage.budgets > 0) {
      const parts: string[] = [];
      if (usage.transactions > 0) parts.push(`${usage.transactions} transaction${usage.transactions === 1 ? '' : 's'}`);
      if (usage.budgets > 0) parts.push(`${usage.budgets} budget${usage.budgets === 1 ? '' : 's'}`);
      throw categoryInUse(`Category "${current.name}" is used by ${parts.join(' and ')} and cannot be deleted`);
    }
    categories.delete(id);
    res.status(204).end();
  });

  return router;
}
