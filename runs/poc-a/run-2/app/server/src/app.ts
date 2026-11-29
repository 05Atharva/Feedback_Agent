import { existsSync } from 'node:fs';
import path from 'node:path';
import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { SERVER_DIR } from './db/connection.js';
import { ApiError, notFound } from './errors.js';
import { budgetsRouter } from './routes/budgets.js';
import { categoriesRouter } from './routes/categories.js';
import { summaryRouter } from './routes/summary.js';
import { transactionsRouter } from './routes/transactions.js';

export const DEFAULT_STATIC_DIR = path.resolve(SERVER_DIR, '..', 'client', 'dist');

export interface AppOptions {
  /** Directory holding the built SPA (index.html). Defaults to ../client/dist. */
  staticDir?: string;
  /** Receives unexpected errors (defaults to console.error). */
  logError?: (err: unknown) => void;
}

function errorBody(code: string, message: string, details?: unknown) {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

export function createApp(db: DatabaseSync, options: AppOptions = {}): Express {
  const staticDir = options.staticDir ?? DEFAULT_STATIC_DIR;
  const logError = options.logError ?? ((err: unknown) => console.error(err));
  const app = express();
  app.disable('x-powered-by');

  const api = express.Router();
  api.use(express.json());
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/categories', categoriesRouter(db));
  api.use('/transactions', transactionsRouter(db));
  api.use('/budgets', budgetsRouter(db));
  api.use('/summary', summaryRouter(db));
  api.use((_req, _res, next) => {
    next(notFound('Route'));
  });
  api.use(apiErrorHandler(logError));
  app.use('/api', api);

  // Built single-page app (production). Missing dist must not affect the API.
  // Files are resolved with `root` so the dotfile check only applies to the part of the path
  // below staticDir (the repository itself may live under a dot-directory).
  app.use(express.static(staticDir, { index: false }));
  const spaFallback: RequestHandler = (req, res, next) => {
    const lastSegment = req.path.split('/').pop() ?? '';
    const looksLikeFile = lastSegment.includes('.');
    if (
      (req.method !== 'GET' && req.method !== 'HEAD') ||
      looksLikeFile ||
      !existsSync(path.join(staticDir, 'index.html'))
    ) {
      next();
      return;
    }
    res.sendFile('index.html', { root: staticDir }, (err) => {
      if (err && !res.headersSent) next(err);
    });
  };
  app.use(spaFallback);
  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });
  app.use(finalErrorHandler(logError));

  return app;
}

function apiErrorHandler(logError: (err: unknown) => void): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof ApiError) {
      res.status(err.status).json(errorBody(err.code, err.message, err.details));
      return;
    }
    const e = err as { type?: string; status?: number; message?: string };
    if (e.type === 'entity.parse.failed') {
      res
        .status(400)
        .json(
          errorBody('VALIDATION_ERROR', 'Malformed JSON in request body', [
            { field: 'body', message: 'must be valid JSON' },
          ]),
        );
      return;
    }
    if (typeof e.status === 'number' && e.status >= 400 && e.status < 500 && e.type) {
      res
        .status(400)
        .json(
          errorBody('VALIDATION_ERROR', 'Invalid request body', [
            { field: 'body', message: e.message ?? 'could not be read' },
          ]),
        );
      return;
    }
    logError(err);
    res.status(500).json(errorBody('INTERNAL_ERROR', 'Internal server error'));
  };
}

/** Last-resort handler so Express's default HTML error page (with stack) is never sent. */
function finalErrorHandler(logError: (err: unknown) => void): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status = (err as { status?: number }).status;
    if (status === 404) {
      res.status(404).type('text/plain').send('Not found');
      return;
    }
    if (status === 400 || status === 403 || status === 416) {
      res.status(400).type('text/plain').send('Bad request');
      return;
    }
    logError(err);
    res.status(500).type('text/plain').send('Internal server error');
  };
}
