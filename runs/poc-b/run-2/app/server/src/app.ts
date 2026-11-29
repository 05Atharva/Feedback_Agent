import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { ErrorRequestHandler, Express } from 'express';
import type { Db } from './db';
import { SERVER_ROOT } from './db';
import { AppError, notFound, validationError } from './errors';
import { BudgetRepository } from './repositories/budgets';
import { CategoryRepository } from './repositories/categories';
import { SummaryRepository } from './repositories/summary';
import { TransactionRepository } from './repositories/transactions';
import { budgetsRouter } from './routes/budgets';
import { categoriesRouter } from './routes/categories';
import { summaryRouter } from './routes/summary';
import { transactionsRouter } from './routes/transactions';

export interface AppOptions {
  /** Directory holding the built client. Defaults to ../client/dist relative to the server package. */
  clientDir?: string;
  /** Silences error logging (used by tests). */
  quiet?: boolean;
}

export function createApp(db: Db, options: AppOptions = {}): Express {
  const clientDir = options.clientDir ?? path.resolve(SERVER_ROOT, '..', 'client', 'dist');

  const categories = new CategoryRepository(db);
  const transactions = new TransactionRepository(db);
  const budgets = new BudgetRepository(db);
  const summary = new SummaryRepository(db);

  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json());
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/categories', categoriesRouter(categories));
  api.use('/transactions', transactionsRouter(transactions, categories));
  api.use('/budgets', budgetsRouter(budgets, categories));
  api.use('/summary', summaryRouter(summary, budgets));
  api.use((_req, _res, next) => {
    next(notFound('Route'));
  });
  app.use('/api', api);

  const indexFile = path.join(clientDir, 'index.html');
  // dotfiles: 'allow' so the app works when the checkout path contains a dot-directory.
  app.use(express.static(clientDir, { index: false, dotfiles: 'allow' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next(notFound('Route'));
    if (!fs.existsSync(indexFile)) {
      res
        .status(503)
        .type('text/plain')
        .send('The client has not been built yet. Run "npm run build" and restart the server.');
      return undefined;
    }
    // A request for a missing file (last segment has an extension, e.g. /assets/x.js) is a real 404,
    // not an SPA route.
    if (path.extname(req.path) !== '') return next(notFound('File'));
    res.sendFile('index.html', { root: clientDir, dotfiles: 'allow' }, (err) => {
      if (err && !res.headersSent) next(notFound('Page'));
    });
    return undefined;
  });

  const onError: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    if (err instanceof AppError) {
      res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }
    const e = err as { type?: string; status?: number };
    if (e.type === 'entity.parse.failed') {
      sendValidation(res, 'Malformed JSON in request body', 'body', 'must be valid JSON');
      return;
    }
    if (e.type === 'entity.too.large') {
      sendValidation(res, 'Request body too large', 'body', 'is too large');
      return;
    }
    if (e.type === 'encoding.unsupported' || e.type === 'charset.unsupported') {
      sendValidation(res, 'Unsupported request encoding', 'body', 'has an unsupported encoding');
      return;
    }
    if (!options.quiet) console.error(err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  };
  app.use(onError);

  return app;
}

function sendValidation(
  res: express.Response,
  message: string,
  field: string,
  detail: string,
): void {
  const err = validationError([{ field, message: detail }], message);
  res.status(err.status).json({
    error: { code: err.code, message: err.message, details: err.details },
  });
}
