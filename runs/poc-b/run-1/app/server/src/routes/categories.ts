import { Router } from 'express';
import { categoryInUse, conflict, notFound } from '../errors.js';
import { CategoryRepository } from '../repositories/categories.js';
import {
  parseCategoryCreate,
  parseCategoryListQuery,
  parseCategoryPatch,
  parseId,
} from '../validation.js';

export function categoryRoutes(categories: CategoryRepository): Router {
  const router = Router();

  const loadOr404 = (rawId: string) => {
    const id = parseId(rawId);
    const category = id === null ? undefined : categories.getById(id);
    if (!category) throw notFound('Category not found');
    return category;
  };

  router.get('/', (req, res) => {
    const { type } = parseCategoryListQuery(req.query);
    res.json(categories.list(type));
  });

  router.post('/', (req, res) => {
    const input = parseCategoryCreate(req.body);
    if (categories.nameExists(input.type, input.name)) {
      throw conflict(`An ${input.type} category named "${input.name}" already exists`);
    }
    res.status(201).json(categories.create(input));
  });

  router.get('/:id', (req, res) => {
    res.json(loadOr404(req.params.id));
  });

  router.patch('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    const patch = parseCategoryPatch(req.body, current.type);
    if (patch.name !== undefined && categories.nameExists(current.type, patch.name, current.id)) {
      throw conflict(`An ${current.type} category named "${patch.name}" already exists`);
    }
    res.json(categories.update(current.id, patch));
  });

  router.delete('/:id', (req, res) => {
    const current = loadOr404(req.params.id);
    if (categories.isInUse(current.id)) {
      throw categoryInUse(
        `Category "${current.name}" is used by transactions or budgets and cannot be deleted`,
      );
    }
    categories.remove(current.id);
    res.status(204).end();
  });

  return router;
}
