import { Router } from 'express';
import { categoryInUse, conflict, notFound } from '../errors';
import type { CategoryRepository } from '../repositories/categories';
import {
  parseCategoryListQuery,
  parseCreateCategory,
  parsePatchCategory,
} from '../validation/categories';
import { parseId } from '../validation/common';

const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'An' : 'A');

export function categoriesRouter(repo: CategoryRepository): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const { type } = parseCategoryListQuery(req.query);
    res.json(repo.list(type));
  });

  router.post('/', (req, res) => {
    const input = parseCreateCategory(req.body);
    if (repo.findByName(input.type, input.name)) {
      throw conflict(
        `${article(input.type)} ${input.type} category named "${input.name}" already exists`,
      );
    }
    res.status(201).json(repo.create(input));
  });

  router.get('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const category = id === null ? undefined : repo.get(id);
    if (!category) throw notFound('Category');
    res.json(category);
  });

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    const current = id === null ? undefined : repo.get(id);
    if (id === null || !current) throw notFound('Category');
    const patch = parsePatchCategory(req.body, current.type);
    if (patch.name !== undefined) {
      const clash = repo.findByName(current.type, patch.name);
      if (clash && clash.id !== id) {
        throw conflict(
          `${article(current.type)} ${current.type} category named "${patch.name}" already exists`,
        );
      }
    }
    res.json(repo.update(id, patch));
  });

  router.delete('/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (id === null || !repo.get(id)) throw notFound('Category');
    if (repo.isInUse(id)) throw categoryInUse();
    repo.delete(id);
    res.status(204).end();
  });

  return router;
}
