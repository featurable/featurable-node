import { APIConnectionError, APIError, APITimeoutError, createAPIError } from './errors.js';
import { VERSION } from './version.js';

/** A `fetch`-compatible function. Matches the global `fetch` signature. */
export type FetchLike = typeof fetch;

/** Query parameter values accepted by the request builder. */
export type QueryValue = string | number | boolean | undefined | null;

/** Per-request overrides that callers may pass to any resource method. */
export interface RequestOptions {
  /** An {@link AbortSignal} to cancel the request. */
  signal?: AbortSignal;
  /** Override the client-level timeout (in milliseconds) for this request. `0` disables it. */
  timeout?: number;
  /** Override the client-level retry count for this request. */
  maxRetries?: number;
  /** Additional headers to merge into this request. */
  headers?: Record<string, string>;
}

/** A fully-described HTTP request. @internal */
export interface RequestConfig extends RequestOptions {
  method: string;
  path: string;
  query?: Record<string, QueryValue>;
  body?: unknown;
}

/** Resolved configuration for the {@link HttpClient}. @internal */
export interface HttpClientConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  maxRetries: number;
  fetch: FetchLike;
  defaultHeaders: Record<string, string>;
}

const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);
const INITIAL_RETRY_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 8_000;

/**
 * A small, dependency-free HTTP client built on the platform `fetch`. Handles
 * authentication, timeouts, JSON (de)serialization, typed errors, and retries
 * with exponential backoff for transient failures.
 *
 * @internal
 */
export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  async request<T>(config: RequestConfig): Promise<T> {
    const url = this.buildUrl(config.path, config.query);
    const maxRetries = config.maxRetries ?? this.config.maxRetries;
    const timeout = config.timeout ?? this.config.timeout;
    const headers = this.buildHeaders(config.headers, config.body);

    const init: RequestInit = { method: config.method, headers };
    if (config.body !== undefined) {
      init.body = JSON.stringify(config.body);
    }

    // Calling the stored fetch as a bare function avoids binding `this` to the
    // config object, which native `fetch` implementations reject.
    const doFetch = this.config.fetch;

    for (let attempt = 0; ; attempt++) {
      const timer = this.createTimeoutSignal(timeout, config.signal);
      let response: Response;

      try {
        response = await doFetch(url, { ...init, signal: timer.signal });
      } catch (error) {
        timer.cleanup();
        if (config.signal?.aborted) {
          throw new APIConnectionError('The request was aborted.', { cause: error });
        }
        if (attempt < maxRetries) {
          await sleep(this.backoff(attempt));
          continue;
        }
        if (timer.timedOut()) {
          throw new APITimeoutError(`Request timed out after ${timeout}ms.`, { cause: error });
        }
        throw new APIConnectionError('Failed to connect to the Featurable API.', { cause: error });
      }

      timer.cleanup();

      if (response.ok) {
        return this.parseBody<T>(response);
      }

      if (attempt < maxRetries && RETRYABLE_STATUS.has(response.status)) {
        await sleep(this.retryDelay(attempt, response));
        continue;
      }

      throw await this.toAPIError(response);
    }
  }

  private buildUrl(path: string, query?: Record<string, QueryValue>): string {
    const url = new URL(joinPath(this.config.baseUrl, path));
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private buildHeaders(extra: Record<string, string> | undefined, body: unknown): Headers {
    const headers = new Headers({
      Accept: 'application/json',
      'User-Agent': `featurable-node/${VERSION}`,
      ...this.config.defaultHeaders,
      ...extra,
    });
    headers.set('X-API-Key', this.config.apiKey);
    if (body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return headers;
  }

  private async parseBody<T>(response: Response): Promise<T> {
    if (response.status === 204) {
      return undefined as T;
    }
    const text = await response.text();
    if (!text) {
      return undefined as T;
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      return JSON.parse(text) as T;
    }
    return text as unknown as T;
  }

  private async toAPIError(response: Response): Promise<APIError> {
    const requestId = response.headers.get('x-request-id') ?? undefined;
    const text = await response.text().catch(() => '');
    let body: unknown;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    const message =
      extractErrorMessage(body) ?? `HTTP ${response.status} ${response.statusText}`.trimEnd();
    const code = isRecord(body) && typeof body.code === 'string' ? body.code : undefined;
    return createAPIError({ status: response.status, requestId, code, body }, message);
  }

  private retryDelay(attempt: number, response: Response): number {
    const retryAfter = response.headers.get('retry-after');
    if (retryAfter) {
      const seconds = Number(retryAfter);
      if (!Number.isNaN(seconds)) {
        return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
      }
      const date = Date.parse(retryAfter);
      if (!Number.isNaN(date)) {
        const diff = date - Date.now();
        if (diff > 0) {
          return Math.min(diff, MAX_RETRY_DELAY_MS);
        }
      }
    }
    return this.backoff(attempt);
  }

  /** Exponential backoff with full jitter. */
  private backoff(attempt: number): number {
    const base = Math.min(INITIAL_RETRY_DELAY_MS * 2 ** attempt, MAX_RETRY_DELAY_MS);
    return base + Math.random() * base * 0.25;
  }

  /**
   * Build an {@link AbortSignal} that aborts when either the caller's signal
   * fires or the timeout elapses, and report which of the two happened.
   */
  private createTimeoutSignal(
    timeout: number,
    userSignal?: AbortSignal,
  ): { signal: AbortSignal; timedOut: () => boolean; cleanup: () => void } {
    const controller = new AbortController();
    let timedOut = false;

    const onAbort = () => controller.abort(userSignal?.reason);
    if (userSignal) {
      if (userSignal.aborted) {
        controller.abort(userSignal.reason);
      } else {
        userSignal.addEventListener('abort', onAbort, { once: true });
      }
    }

    const handle =
      timeout > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeout)
        : undefined;

    return {
      signal: controller.signal,
      timedOut: () => timedOut,
      cleanup: () => {
        if (handle) {
          clearTimeout(handle);
        }
        userSignal?.removeEventListener('abort', onAbort);
      },
    };
  }
}

function joinPath(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractErrorMessage(body: unknown): string | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  if (typeof body.message === 'string') {
    return body.message;
  }
  if (typeof body.error === 'string') {
    return body.error;
  }
  if (isRecord(body.error) && typeof body.error.message === 'string') {
    return body.error.message;
  }
  return undefined;
}
