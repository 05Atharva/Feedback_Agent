export interface ErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ErrorDetail[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const validationError = (details: ErrorDetail[], message = 'Validation failed'): ApiError =>
  new ApiError(400, 'VALIDATION_ERROR', message, details);

export const notFound = (message = 'Resource not found'): ApiError =>
  new ApiError(404, 'NOT_FOUND', message);

export const conflict = (message: string): ApiError => new ApiError(409, 'CONFLICT', message);

export const categoryInUse = (message: string): ApiError =>
  new ApiError(409, 'CATEGORY_IN_USE', message);
