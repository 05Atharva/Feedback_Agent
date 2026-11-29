import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import express, { type Express } from 'express';
import { defaultClientDist } from './config.ts';
import { apiNotFound, errorHandler } from './middleware/errorHandler.ts';
import { createRepositories } from './repositories/index.ts';
import { budgetsRouter } from './routes/budgets.ts';
import { categoriesRouter } from './routes/categories.ts';
import { summaryRouter } from './routes/summary.ts';
import { transactionsRouter } from './routes/transactions.ts';

export interface AppOptions {
  /** Directory holding the built SPA; defaults to <app>/client/dist. */
  clientDist?: string;
}

export function createApp(db: DatabaseSync, options: AppOptions = {}): Express {
  const clientDist = options.clientDist ?? defaultClientDist;
  const repos = createRepositories(db);
  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/categories', categoriesRouter(repos));
  api.use('/transactions', transactionsRouter(repos));
  api.use('/budgets', budgetsRouter(repos));
  api.use('/summary', summaryRouter(repos));
  api.use(apiNotFound);
  app.use('/api', api);

  // Built SPA (same origin). Checked per request so a client build produced after startup is picked up.
  app.use(express.static(clientDist, { index: false }));
  app.get(/^(?!\/api(\/|$)).*/, (_req, res, next) => {
    const indexFile = path.join(clientDist, 'index.html');
    if (!fs.existsSync(indexFile)) {
      res
        .status(404)
        .type('text/plain')
        .send('The client has not been built yet. Run "npm run build" from the app directory.');
      return;
    }
    // `root` keeps dot-directories in the absolute path (e.g. a ".worktrees" parent) from being rejected.
    res.sendFile('index.html', { root: clientDist }, (err) => {
      if (err) next(err);
    });
  });

  app.use(errorHandler);
  return app;
}
