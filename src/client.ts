import { FeaturableError } from './errors.js';
import { HttpClient, type FetchLike } from './http.js';
import { Widgets } from './resources/widgets.js';

/** Options for constructing a {@link Featurable} client. */
export interface FeaturableOptions {
  /**
   * Your Featurable API key. Falls back to the `FEATURABLE_API_KEY` environment
   * variable when omitted.
   */
  apiKey?: string;
  /**
   * Override the API base URL.
   * @defaultValue `"https://featurable.com/api/v2"`
   */
  baseURL?: string;
  /**
   * Per-request timeout in milliseconds. Pass `0` to disable.
   * @defaultValue `60000`
   */
  timeout?: number;
  /**
   * Maximum number of retries for transient failures (network errors and
   * `408`/`409`/`429`/`5xx` responses).
   * @defaultValue `2`
   */
  maxRetries?: number;
  /**
   * A custom `fetch` implementation. Defaults to the global `fetch`
   * (available in Node.js 18+).
   */
  fetch?: FetchLike;
  /** Additional headers sent with every request. */
  defaultHeaders?: Record<string, string>;
}

const DEFAULT_BASE_URL = 'https://featurable.com/api/v2';
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_RETRIES = 2;

/**
 * The Featurable API client.
 *
 * @example
 * ```ts
 * import { Featurable } from 'featurable';
 *
 * const client = new Featurable({ apiKey: process.env.FEATURABLE_API_KEY });
 * const widget = await client.widgets.retrieve('your-widget-uuid');
 * ```
 */
export class Featurable {
  /** Access to widgets and their reviews. */
  readonly widgets: Widgets;

  private readonly http: HttpClient;

  constructor(options: FeaturableOptions = {}) {
    const apiKey = options.apiKey ?? readEnv('FEATURABLE_API_KEY');
    if (!apiKey) {
      throw new FeaturableError(
        'Missing Featurable API key. Pass it as `new Featurable({ apiKey })` or set the ' +
          'FEATURABLE_API_KEY environment variable.',
      );
    }

    const fetchImpl = options.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      throw new FeaturableError(
        'No global `fetch` found. Use Node.js 18+ or pass a `fetch` implementation via `options.fetch`.',
      );
    }

    this.http = new HttpClient({
      apiKey,
      baseUrl: options.baseURL ?? DEFAULT_BASE_URL,
      timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      fetch: fetchImpl,
      defaultHeaders: options.defaultHeaders ?? {},
    });

    this.widgets = new Widgets(this.http);
  }
}

function readEnv(key: string): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    return process.env[key];
  }
  return undefined;
}
