import type { ApiError, ApiErrorCode } from '@spgs/shared';

/** An expected failure that is safe to show to the client. */
export class RequestError extends Error {
  readonly status: number;
  readonly body: ApiError;

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    extra: Omit<ApiError['error'], 'code' | 'message'> = {},
  ) {
    super(message);
    this.status = status;
    this.body = { error: { code, message, ...extra } };
  }
}

export const notFound = (): RequestError => new RequestError(404, 'not_found', 'Not found');

/** Maps anything thrown by the framework or the code to a response without internal details. */
export function toRequestError(error: unknown): RequestError {
  if (error instanceof RequestError) return error;
  const { status, statusCode, getStatus } = (error ?? {}) as {
    status?: unknown;
    statusCode?: unknown;
    getStatus?: unknown;
  };
  const code =
    typeof getStatus === 'function' ? (error as { getStatus(): number }).getStatus() : (status ?? statusCode);
  if (code === 404) return notFound();
  if (code === 413) return new RequestError(413, 'payload_too_large', 'Request body is larger than 1 MB');
  if (typeof code === 'number' && code >= 400 && code < 500) {
    return new RequestError(400, 'invalid_request', 'Invalid request');
  }
  return new RequestError(500, 'internal', 'Internal error');
}

/** Name and code only: database messages can quote stored documents. */
export function describeError(error: unknown): string {
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown };
  return [name, code].filter((part) => typeof part === 'string').join(' ') || typeof error;
}
