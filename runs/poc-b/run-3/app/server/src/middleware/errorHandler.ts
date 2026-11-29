import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, notFound } from '../errors.ts';
import { isForeignKeyViolation } from '../db.ts';

export const apiNotFound: RequestHandler = (_req, _res, next) => {
  next(notFound('Route'));
};

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
}

function body(code: string, message: string, details?: unknown) {
  return { error: details ? { code, message, details } : { code, message } };
}

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  const http = (err ?? {}) as HttpLikeError;
  const status = http.status ?? http.statusCode;
  // Errors raised by the JSON body parser (malformed JSON, too large, bad charset...).
  if (typeof http.type === 'string' && typeof status === 'number' && status >= 400 && status < 500) {
    const message = http.type === 'entity.parse.failed' ? 'Malformed JSON in request body' : 'Invalid request body';
    res.status(400).json(body('VALIDATION_ERROR', message, [{ field: 'body', message }]));
    return;
  }
  if (isForeignKeyViolation(err)) {
    res.status(409).json(body('CONFLICT', 'The request conflicts with related records'));
    return;
  }
  console.error('Unhandled error:', err instanceof Error ? err.message : err);
  res.status(500).json(body('INTERNAL_ERROR', 'An unexpected error occurred'));
};
