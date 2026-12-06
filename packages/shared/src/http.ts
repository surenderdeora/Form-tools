/**
 * The single outbound HTTP client (AGENTS.md §4, §13): timeouts, exponential backoff with full
 * jitter, Retry-After support, a per-client circuit breaker and typed AppErrors. It only calls
 * URLs configured in code or by the owner — never URLs supplied by visitors.
 */
import type { z } from 'zod';
import { AppError } from './errors';

export interface CircuitBreakerOptions {
  /** Consecutive failures that open the circuit. */
  readonly failureThreshold: number;
  /** How long the circuit stays open before one trial request is allowed. */
  readonly cooldownMs: number;
}

export interface HttpClientOptions {
  readonly name: string;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly retries?: number;
  readonly retryBaseDelayMs?: number;
  readonly retryMaxDelayMs?: number;
  readonly circuitBreaker?: CircuitBreakerOptions | false;
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  readonly fetchImpl?: typeof fetch;
  readonly random?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

export interface HttpRequestOptions {
  readonly method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Absolute URL, or a path appended to `baseUrl`. */
  readonly url: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly json?: unknown;
  readonly body?: string | URLSearchParams | Uint8Array<ArrayBuffer>;
  readonly timeoutMs?: number;
  readonly retries?: number;
  /** POST/PATCH are retried only when the caller marks them idempotent. */
  readonly idempotent?: boolean;
  readonly signal?: AbortSignal;
}

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'PUT', 'DELETE']);

type CircuitState =
  | { readonly kind: 'closed'; readonly failures: number }
  | { readonly kind: 'open'; readonly until: number }
  | { readonly kind: 'half-open' };

export interface HttpClient {
  readonly name: string;
  /** Sends the request; resolves with the final Response (any status) after retries. */
  request(options: HttpRequestOptions): Promise<Response>;
  /** Sends the request and parses a 2xx JSON body with `schema`; throws AppError otherwise. */
  json<T>(options: HttpRequestOptions, schema: z.ZodType<T>): Promise<T>;
  /** Current circuit state, for health reporting. */
  circuitState(): 'closed' | 'open' | 'half-open';
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Parses Retry-After (seconds or HTTP date) into milliseconds. */
export function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}

export function createHttpClient(options: HttpClientOptions): HttpClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const random = options.random ?? Math.random;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const defaultRetries = options.retries ?? 2;
  const baseDelay = options.retryBaseDelayMs ?? 250;
  const maxDelay = options.retryMaxDelayMs ?? 4_000;
  const breaker = options.circuitBreaker ?? { failureThreshold: 5, cooldownMs: 30_000 };
  let circuit: CircuitState = { kind: 'closed', failures: 0 };

  function circuitState(): 'closed' | 'open' | 'half-open' {
    if (circuit.kind === 'open' && now() >= circuit.until) circuit = { kind: 'half-open' };
    return circuit.kind;
  }

  function recordSuccess(): void {
    circuit = { kind: 'closed', failures: 0 };
  }

  function recordFailure(): void {
    if (breaker === false) return;
    if (circuit.kind === 'half-open') {
      circuit = { kind: 'open', until: now() + breaker.cooldownMs };
      return;
    }
    const failures = circuit.kind === 'closed' ? circuit.failures + 1 : breaker.failureThreshold;
    circuit =
      failures >= breaker.failureThreshold
        ? { kind: 'open', until: now() + breaker.cooldownMs }
        : { kind: 'closed', failures };
  }

  function backoff(attempt: number): number {
    const ceiling = Math.min(maxDelay, baseDelay * 2 ** attempt);
    return Math.floor(random() * ceiling);
  }

  function resolveUrl(url: string): string {
    if (/^https?:\/\//i.test(url)) return url;
    if (options.baseUrl === undefined) throw new AppError('INTERNAL', { client: options.name });
    return `${options.baseUrl.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  }

  function cancelled(): AppError {
    return new AppError('PROCESSING_CANCELLED', { client: options.name });
  }

  async function attemptOnce(request: HttpRequestOptions, url: string): Promise<Response> {
    const headers = new Headers(options.defaultHeaders);
    for (const [key, value] of Object.entries(request.headers ?? {})) headers.set(key, value);
    let body: BodyInit | undefined = request.body;
    if (request.json !== undefined) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(request.json);
    }
    const timeout = AbortSignal.timeout(request.timeoutMs ?? timeoutMs);
    const signal =
      request.signal === undefined ? timeout : AbortSignal.any([timeout, request.signal]);
    try {
      return await fetchImpl(url, {
        method: request.method ?? 'GET',
        headers,
        ...(body === undefined ? {} : { body }),
        signal,
        redirect: 'error',
      });
    } catch (error) {
      if (request.signal?.aborted === true) {
        throw new AppError('PROCESSING_CANCELLED', { client: options.name }, { cause: error });
      }
      if (timeout.aborted) {
        throw new AppError('UPSTREAM_TIMEOUT', { client: options.name }, { cause: error });
      }
      throw new AppError('UPSTREAM_FAILED', { client: options.name }, { cause: error });
    }
  }

  async function request(request: HttpRequestOptions): Promise<Response> {
    // A bad URL is a programming error: fail fast as INTERNAL, without retries or breaker counts.
    const url = resolveUrl(request.url);
    if (breaker !== false && circuitState() === 'open') {
      throw new AppError('CIRCUIT_OPEN', { client: options.name });
    }
    const method = request.method ?? 'GET';
    const canRetry = IDEMPOTENT_METHODS.has(method) || request.idempotent === true;
    const retries = canRetry ? (request.retries ?? defaultRetries) : 0;
    let lastError: AppError | null = null;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      // An already-aborted signal never fires 'abort' again, so check before every attempt.
      if (request.signal?.aborted === true) throw cancelled();
      try {
        const response = await attemptOnce(request, url);
        if (!RETRYABLE_STATUSES.has(response.status)) {
          if (response.status < 500) recordSuccess();
          return response;
        }
        if (response.status >= 500) recordFailure();
        if (attempt === retries) return response;
        const retryAfter = parseRetryAfter(response.headers.get('retry-after'), now());
        await response.body?.cancel();
        await sleep(Math.min(maxDelay, retryAfter ?? backoff(attempt)));
      } catch (error) {
        if (!(error instanceof AppError) || error.code === 'PROCESSING_CANCELLED') throw error;
        recordFailure();
        lastError = error;
        if (attempt === retries) throw error;
        await sleep(backoff(attempt));
      }
    }
    throw lastError ?? new AppError('UPSTREAM_FAILED', { client: options.name });
  }

  async function json<T>(requestOptions: HttpRequestOptions, schema: z.ZodType<T>): Promise<T> {
    const response = await request(requestOptions);
    if (!response.ok) {
      await response.body?.cancel();
      throw new AppError('UPSTREAM_FAILED', { client: options.name, status: response.status });
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new AppError(
        'UPSTREAM_FAILED',
        { client: options.name, reason: 'invalid-json' },
        {
          cause: error,
        },
      );
    }
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError('UPSTREAM_FAILED', { client: options.name, reason: 'unexpected-shape' });
    }
    return parsed.data;
  }

  return { name: options.name, request, json, circuitState };
}
