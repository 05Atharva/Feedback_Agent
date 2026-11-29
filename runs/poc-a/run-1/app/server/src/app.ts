import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { CLIENT_DIST_DIR } from './config.js';
import type { Db } from './db.js';
import { HttpError, notFound } from './errors.js';
import { budgetsRouter } from './routes/budgets.js';
import { categoriesRouter } from './routes/categories.js';
import { summaryRouter } from './routes/summary.js';
import { transactionsRouter } from './routes/transactions.js';

export interface AppOptions {
  /** Directory holding the built client; defaults to `<server package>/../client/dist`. */
  clientDist?: string;
}

interface BodyParserError {
  type?: string;
  status?: number;
}

function errorBody(code: string, message: string, details?: unknown): object {
  return { error: details ? { code, message, details } : { code, message } };
}

// Express identifies error handlers by their four-argument signature.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json(errorBody(err.code, err.message, err.details));
    return;
  }
  const parseErr = err as BodyParserError;
  if (parseErr?.type === 'entity.parse.failed' || parseErr?.type === 'entity.too.large' || parseErr?.type?.startsWith('encoding.')) {
    const message =
      parseErr.type === 'entity.too.large' ? 'The request body is too large.' : 'The request body is not valid JSON.';
    res.status(400).json(errorBody('VALIDATION_ERROR', message, [{ field: 'body', message: 'must be valid JSON' }]));
    return;
  }
  console.error('Unhandled error:', err instanceof Error ? err.message : err);
  res.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong on our side. Please try again.'));
};

export function createApp(db: Db, options: AppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/categories', categoriesRouter(db));
  app.use('/api/transactions', transactionsRouter(db));
  app.use('/api/budgets', budgetsRouter(db));
  app.use('/api/summary', summaryRouter(db));

  app.use('/api', (_req, _res, next) => {
    next(notFound('The requested API route'));
  });

  const clientDist = options.clientDist ?? CLIENT_DIST_DIR;
  const indexHtml = path.join(clientDist, 'index.html');
  app.use(express.static(clientDist));
  app.get(/^(?!\/api(\/|$)).*/, (_req, res, next) => {
    if (!fs.existsSync(indexHtml)) {
      next(notFound('The requested page'));
      return;
    }
    res.sendFile(indexHtml);
  });

  app.use((_req, _res, next) => {
    next(notFound('The requested page'));
  });
  app.use(errorHandler);
  return app;
}
