export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'CATEGORY_IN_USE'
  | 'INTERNAL_ERROR';

export interface FieldIssue {
  field: string;
  message: string;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: FieldIssue[] | undefined;

  constructor(status: number, code: ErrorCode, message: string, details?: FieldIssue[]) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function validationError(details: FieldIssue[], message = 'Validation failed'): AppError {
  return new AppError(400, 'VALIDATION_ERROR', message, details);
}

export function notFound(what: string): AppError {
  return new AppError(404, 'NOT_FOUND', `${what} not found`);
}

export function conflict(message: string): AppError {
  return new AppError(409, 'CONFLICT', message);
}

export function categoryInUse(message: string): AppError {
  return new AppError(409, 'CATEGORY_IN_USE', message);
}
