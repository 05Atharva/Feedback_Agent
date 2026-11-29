export type ErrorCode =
  'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'CATEGORY_IN_USE' | 'INTERNAL_ERROR';

export interface FieldIssue {
  field: string;
  message: string;
}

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

export const validationError = (details: FieldIssue[], message = 'Validation failed'): AppError =>
  new AppError(400, 'VALIDATION_ERROR', message, details);

export const notFound = (what = 'Resource'): AppError =>
  new AppError(404, 'NOT_FOUND', `${what} not found`);

export const conflict = (message: string): AppError => new AppError(409, 'CONFLICT', message);

export const categoryInUse = (): AppError =>
  new AppError(
    409,
    'CATEGORY_IN_USE',
    'Category is used by transactions or budgets and cannot be deleted',
  );
