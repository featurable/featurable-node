import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  APITimeoutError,
  AuthenticationError,
  Featurable,
  FeaturableError,
  NotFoundError,
} from '../src/index.js';

const WIDGET = {
  success: true,
  widget: {
    uuid: 'widget-uuid',
    config: { layout: 'grid', language: 'en' },
    reviews: [
      {
        id: 'review-1',
        platform: 'google',
        author: { name: 'Ada Lovelace', avatarUrl: null, profileUrl: null },
        rating: { value: 5, max: 5 },
        text: 'Fantastic service!',
      },
    ],
    isExampleReviews: false,
    gbpLocationUuid: 'gbp-uuid',
    gbpLocationSummary: { reviewsCount: 42, rating: 4.9, writeAReviewUri: 'https://g.page/r/x' },
    showBranding: true,
  },
};

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Featurable', () => {
  it('throws when no API key is provided', () => {
    const previous = process.env.FEATURABLE_API_KEY;
    delete process.env.FEATURABLE_API_KEY;
    try {
      expect(() => new Featurable()).toThrow(FeaturableError);
    } finally {
      if (previous !== undefined) {
        process.env.FEATURABLE_API_KEY = previous;
      }
    }
  });

  it('reads the API key from the environment', () => {
    const previous = process.env.FEATURABLE_API_KEY;
    process.env.FEATURABLE_API_KEY = 'env-key';
    try {
      expect(() => new Featurable({ fetch: vi.fn() })).not.toThrow();
    } finally {
      if (previous === undefined) {
        delete process.env.FEATURABLE_API_KEY;
      } else {
        process.env.FEATURABLE_API_KEY = previous;
      }
    }
  });
});

describe('widgets.retrieve', () => {
  it('requests the correct URL with authentication headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(WIDGET));
    const client = new Featurable({ apiKey: 'secret', fetch: fetchMock });

    const widget = await client.widgets.retrieve('widget-uuid');

    expect(widget.uuid).toBe('widget-uuid');
    expect(widget.reviews).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://featurable.com/api/v2/widgets/widget-uuid');
    expect(init.method).toBe('GET');
    expect((init.headers as Headers).get('X-API-Key')).toBe('secret');
    expect((init.headers as Headers).get('Accept')).toBe('application/json');
  });

  it('encodes the uuid path segment', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(WIDGET));
    const client = new Featurable({ apiKey: 'secret', fetch: fetchMock });

    await client.widgets.retrieve('a b/c');

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe('https://featurable.com/api/v2/widgets/a%20b%2Fc');
  });

  it('rejects an empty uuid without making a request', async () => {
    const fetchMock = vi.fn();
    const client = new Featurable({ apiKey: 'secret', fetch: fetchMock });

    await expect(client.widgets.retrieve('')).rejects.toBeInstanceOf(FeaturableError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a 404 response to NotFoundError', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ success: false, message: 'Widget not found' }, { status: 404 }),
      );
    const client = new Featurable({ apiKey: 'secret', fetch: fetchMock });

    await expect(client.widgets.retrieve('missing')).rejects.toMatchObject({
      name: 'NotFoundError',
      status: 404,
      message: 'Widget not found',
    });
    await expect(client.widgets.retrieve('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('maps a 401 response to AuthenticationError', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: 'Invalid API key' }, { status: 401 }));
    const client = new Featurable({ apiKey: 'bad', fetch: fetchMock });

    await expect(client.widgets.retrieve('x')).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('does not retry non-retryable errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: 'nope' }, { status: 404 }));
    const client = new Featurable({ apiKey: 'secret', fetch: fetchMock, maxRetries: 3 });

    await expect(client.widgets.retrieve('x')).rejects.toBeInstanceOf(NotFoundError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('retries retryable errors and eventually succeeds', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ message: 'slow down' }, { status: 429 }))
      .mockResolvedValueOnce(jsonResponse(WIDGET));
    const client = new Featurable({
      apiKey: 'secret',
      fetch: fetchMock,
      maxRetries: 2,
      timeout: 0,
    });

    const promise = client.widgets.retrieve('widget-uuid');
    await vi.runAllTimersAsync();
    const widget = await promise;

    expect(widget.uuid).toBe('widget-uuid');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('throws APITimeoutError when a request exceeds the timeout', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError')),
          );
        }),
    );
    const client = new Featurable({
      apiKey: 'secret',
      fetch: fetchMock as unknown as typeof fetch,
      timeout: 1_000,
      maxRetries: 0,
    });

    const promise = client.widgets.retrieve('widget-uuid');
    const assertion = expect(promise).rejects.toBeInstanceOf(APITimeoutError);
    await vi.advanceTimersByTimeAsync(1_100);
    await assertion;
  });
});
