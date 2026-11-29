import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { notFound } from './errors.js';
import { apiNotFound, errorHandler } from './middleware/error.js';
import { budgetsRouter } from './routes/budgets.js';
import { categoriesRouter } from './routes/categories.js';
import { summaryRouter } from './routes/summary.js';
import { transactionsRouter } from './routes/transactions.js';

export interface AppOptions {
  /** Directory with the built SPA. When it (or its index.html) is missing only the API is served. */
  clientDist?: string;
}

export function createApp(db: DatabaseSync, options: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');

  const clientDist = options.clientDist;
  if (clientDist) {
    app.use(express.static(clientDist, { index: false }));
  }

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/categories', categoriesRouter(db));
  api.use('/transactions', transactionsRouter(db));
  api.use('/budgets', budgetsRouter(db));
  api.use('/summary', summaryRouter(db));
  api.use(apiNotFound);
  app.use('/api', api);

  // SPA fallback: every other GET/HEAD returns index.html when a client build exists.
  app.use((req, res, next) => {
    const indexFile = clientDist ? path.join(clientDist, 'index.html') : undefined;
    if ((req.method === 'GET' || req.method === 'HEAD') && indexFile && fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
      return;
    }
    next(notFound('Route'));
  });

  app.use(errorHandler);
  return app;
}
