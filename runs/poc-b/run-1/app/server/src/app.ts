import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express, { ErrorRequestHandler, Express, NextFunction, Request, Response } from 'express';
import { defaultClientDist } from './config.js';
import { Db } from './db.js';
import { ApiError, notFound } from './errors.js';
import { createBudgetRepository } from './repositories/budgets.js';
import { createCategoryRepository } from './repositories/categories.js';
import { createSummaryRepository } from './repositories/summary.js';
import { createTransactionRepository } from './repositories/transactions.js';
import { budgetRoutes } from './routes/budgets.js';
import { categoryRoutes } from './routes/categories.js';
import { summaryRoutes } from './routes/summary.js';
import { transactionRoutes } from './routes/transactions.js';

export interface AppOptions {
  db: Db;
  /** Folder holding the built SPA. Defaults to `app/client/dist`. */
  clientDist?: string;
  /** Silence logging of unexpected errors (used by tests). */
  quiet?: boolean;
}

interface BodyParserError extends Error {
  type?: string;
}

export function createApp({ db, clientDist = defaultClientDist, quiet = false }: AppOptions): Express {
  const categories = createCategoryRepository(db);
  const transactions = createTransactionRepository(db);
  const budgets = createBudgetRepository(db);
  const summary = createSummaryRepository(db);

  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/categories', categoryRoutes(categories));
  api.use('/transactions', transactionRoutes(transactions, categories));
  api.use('/budgets', budgetRoutes(budgets, categories));
  api.use('/summary', summaryRoutes(summary, budgets));
  api.use((_req, _res, next) => next(notFound('Route not found')));
  app.use('/api', api);

  // Built single-page app: static files, then index.html for any other GET.
  const indexHtml = join(clientDist, 'index.html');
  const serveStatic = express.static(clientDist);
  app.use((req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !existsSync(indexHtml)) return next();
    return serveStatic(req, res, next);
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !existsSync(indexHtml)) return next();
    return res.sendFile(indexHtml);
  });
  app.use((_req, _res, next) => next(notFound('Not found')));

  const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError) {
      res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }
    const parseErr = err as BodyParserError;
    if (parseErr?.type === 'entity.parse.failed' || parseErr?.type === 'entity.too.large') {
      const tooLarge = parseErr.type === 'entity.too.large';
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: tooLarge ? 'Request body too large' : 'Malformed JSON in request body',
          details: [
            {
              field: 'body',
              message: tooLarge ? 'must be at most 100kb' : 'must be valid JSON',
            },
          ],
        },
      });
      return;
    }
    if (!quiet) console.error('Unhandled error:', err);
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
  };
  app.use(errorHandler);

  return app;
}
