export interface FieldIssue {
  field: string;
  message: string;
}

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'CATEGORY_IN_USE'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: FieldIssue[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function validationError(details: FieldIssue[], message = 'Validation failed'): AppError {
  if (details.length === 0) {
    details = [{ field: 'body', message: 'is invalid' }];
  }
  return new AppError(400, 'VALIDATION_ERROR', message, details);
}

export function notFound(what = 'Resource'): AppError {
  return new AppError(404, 'NOT_FOUND', `${what} not found`);
}

export function conflict(message: string): AppError {
  return new AppError(409, 'CONFLICT', message);
}

export function categoryInUse(message: string): AppError {
  return new AppError(409, 'CATEGORY_IN_USE', message);
}
