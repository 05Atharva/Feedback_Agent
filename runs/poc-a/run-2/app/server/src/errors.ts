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

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: FieldIssue[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function validationError(details: FieldIssue[], message = 'Validation failed'): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message, details);
}

export function notFound(what = 'Resource'): ApiError {
  return new ApiError(404, 'NOT_FOUND', `${what} not found`);
}

export function conflict(message: string): ApiError {
  return new ApiError(409, 'CONFLICT', message);
}
