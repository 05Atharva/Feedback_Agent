import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, notFound } from '../errors.js';

/** True for SQLite UNIQUE constraint failures raised by node:sqlite. */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}

/** Catch-all for unknown `/api/*` routes. */
export const apiNotFound: RequestHandler = (_req, _res, next) => {
  next(notFound('Route'));
};

function clientStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const e = err as { status?: unknown; statusCode?: unknown };
  const status = typeof e.status === 'number' ? e.status : e.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof AppError) {
    const body: { code: string; message: string; details?: unknown } = { code: err.code, message: err.message };
    if (err.details) body.details = err.details;
    res.status(err.status).json({ error: body });
    return;
  }
  // Malformed percent-encoding in the path (e.g. /api/categories/%zz): not a valid id, so not found.
  if (err instanceof URIError) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
    return;
  }
  // Any other client error raised by Express or its middleware (bad JSON, payload too large, ...).
  const status = clientStatus(err);
  if (status !== undefined) {
    if (status === 404) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
      return;
    }
    const type = (err as { type?: unknown }).type;
    const tooLarge = type === 'entity.too.large';
    const parseFailed = type === 'entity.parse.failed';
    const message = tooLarge
      ? 'Request body is too large'
      : parseFailed
        ? 'Request body is not valid JSON'
        : 'Request could not be processed';
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: [
          { field: 'body', message: tooLarge ? 'is too large' : parseFailed ? 'must be valid JSON' : 'is invalid' },
        ],
      },
    });
    return;
  }
  if (process.env.NODE_ENV !== 'test') {
    console.error('Unhandled error:', err instanceof Error ? err.message : err);
  }
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
};
