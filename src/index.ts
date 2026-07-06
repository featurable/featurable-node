export { Featurable, Featurable as default } from './client.js';
export type { FeaturableOptions } from './client.js';

export { Widgets } from './resources/widgets.js';

export type { FetchLike, RequestOptions } from './http.js';

export {
  FeaturableError,
  APIError,
  APIConnectionError,
  APITimeoutError,
  BadRequestError,
  AuthenticationError,
  PermissionDeniedError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  InternalServerError,
} from './errors.js';
export type { APIErrorDetails } from './errors.js';

export type * from './types.js';

export { VERSION } from './version.js';
