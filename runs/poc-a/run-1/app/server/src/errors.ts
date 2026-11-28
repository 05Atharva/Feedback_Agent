export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'CATEGORY_IN_USE'
  | 'INTERNAL_ERROR';

export interface FieldError {
  field: string;
  message: string;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: FieldError[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function validationError(details: FieldError[], message = 'The request is invalid.'): HttpError {
  const fields = details.map((d) => d.field).join(', ');
  return new HttpError(400, 'VALIDATION_ERROR', fields ? `${message} Check: ${fields}.` : message, details);
}

export function notFound(what: string): HttpError {
  return new HttpError(404, 'NOT_FOUND', `${what} was not found.`);
}

export function conflict(message: string): HttpError {
  return new HttpError(409, 'CONFLICT', message);
}

export function categoryInUse(message: string): HttpError {
  return new HttpError(409, 'CATEGORY_IN_USE', message);
}

/** Collects every invalid field so a response can report all of them at once. */
export class Issues {
  readonly list: FieldError[] = [];

  add(field: string, message: string): void {
    if (!this.list.some((i) => i.field === field)) this.list.push({ field, message });
  }

  has(field: string): boolean {
    return this.list.some((i) => i.field === field);
  }

  get any(): boolean {
    return this.list.length > 0;
  }

  throwIfAny(): void {
    if (this.any) throw validationError(this.list);
  }
}
