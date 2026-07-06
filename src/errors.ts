/**
 * Structured details attached to an {@link APIError}.
 */
export interface APIErrorDetails {
  /** The HTTP status code returned by the API. */
  status: number;
  /** The value of the `x-request-id` response header, when present. */
  requestId?: string;
  /** A machine-readable error code returned in the response body, when present. */
  code?: string;
  /** The parsed response body (JSON object, string, or `undefined`). */
  body?: unknown;
}

/**
 * Base class for every error thrown by this SDK. Catch this to handle any
 * Featurable-related failure.
 */
export class FeaturableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = 'FeaturableError';
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
    // Restore the prototype chain for instances created across module/realm
    // boundaries or when targeting older runtimes.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Thrown when the request could not reach the API (DNS, TLS, socket errors). */
export class APIConnectionError extends FeaturableError {
  constructor(message = 'Connection error.', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'APIConnectionError';
  }
}

/** Thrown when a request exceeds the configured timeout. */
export class APITimeoutError extends APIConnectionError {
  constructor(message = 'Request timed out.', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'APITimeoutError';
  }
}

/**
 * Thrown when the API responds with a non-2xx status code. Inspect
 * {@link APIError.status} or catch a specific subclass to branch on the result.
 */
export class APIError extends FeaturableError {
  /** The HTTP status code returned by the API. */
  readonly status: number;
  /** The value of the `x-request-id` response header, when present. */
  readonly requestId?: string;
  /** A machine-readable error code returned in the response body, when present. */
  readonly code?: string;
  /** The parsed response body. */
  readonly body: unknown;

  constructor(message: string, details: APIErrorDetails) {
    super(message);
    this.name = 'APIError';
    this.status = details.status;
    this.requestId = details.requestId;
    this.code = details.code;
    this.body = details.body;
  }
}

/** HTTP 400 — the request was malformed or failed validation. */
export class BadRequestError extends APIError {
  override name = 'BadRequestError';
}

/** HTTP 401 — the API key is missing or invalid. */
export class AuthenticationError extends APIError {
  override name = 'AuthenticationError';
}

/** HTTP 403 — the API key is valid but not permitted to perform the request. */
export class PermissionDeniedError extends APIError {
  override name = 'PermissionDeniedError';
}

/** HTTP 404 — the requested resource does not exist. */
export class NotFoundError extends APIError {
  override name = 'NotFoundError';
}

/** HTTP 409 — the request conflicts with the current state of the resource. */
export class ConflictError extends APIError {
  override name = 'ConflictError';
}

/** HTTP 429 — the request was rate limited. Respect the `Retry-After` header. */
export class RateLimitError extends APIError {
  override name = 'RateLimitError';
}

/** HTTP 5xx — the API encountered an unexpected error. */
export class InternalServerError extends APIError {
  override name = 'InternalServerError';
}

/**
 * Construct the most specific {@link APIError} subclass for a given status code.
 * @internal
 */
export function createAPIError(details: APIErrorDetails, message: string): APIError {
  switch (details.status) {
    case 400:
      return new BadRequestError(message, details);
    case 401:
      return new AuthenticationError(message, details);
    case 403:
      return new PermissionDeniedError(message, details);
    case 404:
      return new NotFoundError(message, details);
    case 409:
      return new ConflictError(message, details);
    case 429:
      return new RateLimitError(message, details);
    default:
      if (details.status >= 500) {
        return new InternalServerError(message, details);
      }
      return new APIError(message, details);
  }
}
