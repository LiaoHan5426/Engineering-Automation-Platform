import { ofetch, type $Fetch, type FetchOptions } from "ofetch";

export interface HttpTransportError {
  status?: number;
  message: string;
  url?: string;
}

export interface HttpTransportOptions {
  readonly baseUrl?: string;
  readonly getToken?: () => string | null | undefined;
  readonly onUnauthorized?: () => void;
  readonly onError?: (error: HttpTransportError) => void;
  readonly timeoutMs?: number;
  readonly retry?: number;
  readonly fetchImpl?: typeof fetch;
}

function mergeSignal(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number | undefined,
): AbortSignal | undefined {
  if (!timeoutMs || timeoutMs <= 0) {
    return callerSignal ?? undefined;
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([callerSignal, timeoutSignal]);
  }
  return callerSignal;
}

/**
 * Creates a standard `fetch`-compatible function with token injection, timeout,
 * and 401 unauthorized handling—designed to be passed into `openapi-fetch`.
 */
export function createHttpFetch(options: HttpTransportOptions = {}): typeof fetch {
  const baseFetch = options.fetchImpl ?? globalThis.fetch;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    const token = options.getToken?.()?.trim();
    if (token && !headers.has("authorization")) {
      headers.set("authorization", `Bearer ${token}`);
    }

    const signal = mergeSignal(init?.signal, options.timeoutMs);
    const response = await baseFetch(input, {
      ...init,
      headers,
      ...(signal !== undefined ? { signal } : {}),
    });

    if (response.status === 401) {
      options.onUnauthorized?.();
    }
    if (!response.ok) {
      options.onError?.({
        status: response.status,
        message: response.statusText || `HTTP ${response.status}`,
        url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      });
    }
    return response;
  };
}

/**
 * Creates a lightweight `ofetch` client for non-OpenAPI or ad-hoc HTTP requests
 * sharing the same auth, timeout, retry, and error hooks.
 */
export function createHttpClient(options: HttpTransportOptions = {}): $Fetch {
  const defaults: FetchOptions = {
    ...(options.baseUrl ? { baseURL: options.baseUrl.replace(/\/+$/, "") } : {}),
    ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
    ...(options.retry !== undefined ? { retry: options.retry } : {}),
    onRequest({ options: reqOptions }) {
      const token = options.getToken?.()?.trim();
      if (!token) return;
      const headers = new Headers(reqOptions.headers);
      if (!headers.has("authorization")) {
        headers.set("authorization", `Bearer ${token}`);
      }
      reqOptions.headers = headers;
    },
    onResponseError({ request, response }) {
      if (response.status === 401) {
        options.onUnauthorized?.();
      }
      options.onError?.({
        status: response.status,
        message: response.statusText || `HTTP ${response.status}`,
        url: typeof request === "string" ? request : request.url,
      });
    },
  };

  return ofetch.create(defaults);
}
