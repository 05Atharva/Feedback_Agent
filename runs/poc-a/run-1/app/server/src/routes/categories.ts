import { Router } from 'express';
import type { Db } from '../db.js';
import * as service from '../services/categories.js';
import { validateCategoryListQuery, validateCategoryPatch, validateNewCategory } from '../validation/categories.js';
import { parseId } from '../validation/common.js';

export function categoriesRouter(db: Db): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.json(service.listCategories(db, validateCategoryListQuery(req.query)));
  });

  router.post('/', (req, res) => {
    res.status(201).json(service.createCategory(db, validateNewCategory(req.body)));
  });

  router.get('/:id', (req, res) => {
    res.json(service.requireCategory(db, parseId(req.params.id)));
  });

  router.patch('/:id', (req, res) => {
    const current = service.requireCategory(db, parseId(req.params.id));
    res.json(service.updateCategory(db, current, validateCategoryPatch(req.body, current)));
  });

  router.delete('/:id', (req, res) => {
    service.removeCategory(db, service.requireCategory(db, parseId(req.params.id)));
    res.status(204).end();
  });

  return router;
}
