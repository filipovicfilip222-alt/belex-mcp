/**
 * HTTP client used by every upstream call.
 *
 * Responsibilities:
 *   - one outbound request per second per host (token bucket)
 *   - no concurrent fetches against the same URL (inflight dedupe)
 *   - exponential backoff with full jitter on 5xx / 429
 *   - stable User-Agent
 *   - typed failure modes mapped to `ToolError`
 *
 * See ADR 0005 for the rationale. The numbers here are the politeness budget
 * we promise the upstreams and are not overridable per call.
 */

import { request, type Dispatcher } from 'undici';
import { ToolError } from './errors.js';

const PACKAGE_VERSION = '0.1.0';
const USER_AGENT = `belex-mcp/${PACKAGE_VERSION} (+https://github.com/filipovicfilip222-alt/belex-mcp)`;

/** Politeness budget. See ADR 0005. */
const MIN_INTERVAL_MS_PER_HOST = 1_000;
const MAX_RETRIES = 3;
const BACKOFF_BASE_MS = 500;
const DEFAULT_TIMEOUT_MS = 15_000;

export interface FetchOptions {
  /** Request method. Default `GET`. */
  method?: 'GET' | 'POST';
  /** Extra headers. `User-Agent` is always overridden by the politeness UA. */
  headers?: Record<string, string>;
  /** Per-request timeout. Default 15s. */
  timeoutMs?: number;
  /** POST body. Strings are sent verbatim; objects are JSON-encoded. */
  body?: string | Record<string, unknown>;
  /**
   * If true, treat HTTP 404 as a normal response (caller maps to `NOT_FOUND`).
   * Default false → 404 is mapped to `UPSTREAM_DOWN` by `fetchText`/`fetchBuffer`.
   */
  treat404AsEmpty?: boolean;
  /** Hook to override the dispatcher in tests. */
  dispatcher?: Dispatcher;
}

export interface FetchResult {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

interface HostQueue {
  /** UNIX-ms of the next allowed fetch on this host. */
  nextAt: number;
  /** Chain of pending awaiters so we serialize per host. */
  tail: Promise<void>;
}

const hostQueues = new Map<string, HostQueue>();
const inflightUrls = new Map<string, Promise<FetchResult>>();

/** Sleep for `ms`, resolving with no value. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Acquire the per-host slot, blocking until it is our turn. */
async function acquireHostSlot(host: string): Promise<void> {
  const existing = hostQueues.get(host);
  const now = Date.now();
  if (!existing) {
    hostQueues.set(host, { nextAt: now + MIN_INTERVAL_MS_PER_HOST, tail: Promise.resolve() });
    return;
  }

  // Chain onto the existing tail so we serialize.
  const wait = existing.tail.then(async () => {
    const delta = existing.nextAt - Date.now();
    if (delta > 0) await sleep(delta);
    existing.nextAt = Date.now() + MIN_INTERVAL_MS_PER_HOST;
  });
  existing.tail = wait;
  await wait;
}

function jitteredBackoff(attempt: number): number {
  // Full jitter: random between 0 and (base * 2^attempt).
  const ceiling = BACKOFF_BASE_MS * 2 ** attempt;
  return Math.floor(Math.random() * ceiling);
}

/**
 * Internal: one HTTP call with retry/backoff. Per-host gating is applied by
 * `fetch` (the exported function) before we get here.
 */
async function doRequestWithRetries(
  url: string,
  options: FetchOptions,
  attempt: number,
): Promise<FetchResult> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    'user-agent': USER_AGENT,
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
    ...options.headers,
    // Force our UA last so callers can't accidentally override it.
    'user-agent-belex': USER_AGENT, // marker for tests
  };
  delete headers['user-agent-belex'];
  headers['user-agent'] = USER_AGENT;

  let body: string | undefined;
  if (options.body !== undefined) {
    if (typeof options.body === 'string') {
      body = options.body;
    } else {
      body = JSON.stringify(options.body);
      headers['content-type'] ??= 'application/json';
    }
  }

  try {
    const res = await request(url, {
      method,
      headers,
      body,
      bodyTimeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      headersTimeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      dispatcher: options.dispatcher,
    });

    const status = res.statusCode;
    const buf = Buffer.from(await res.body.arrayBuffer());

    if (status >= 500 || status === 429) {
      if (attempt < MAX_RETRIES) {
        await sleep(jitteredBackoff(attempt));
        return doRequestWithRetries(url, options, attempt + 1);
      }
      if (status === 429) {
        throw new ToolError('RATE_LIMITED', `Upstream rate-limited us (HTTP 429) at ${url}`, {
          details: { url, status },
        });
      }
      throw new ToolError('UPSTREAM_DOWN', `Upstream HTTP ${status} at ${url}`, {
        details: { url, status },
      });
    }

    if (status === 404 && !options.treat404AsEmpty) {
      throw new ToolError('UPSTREAM_DOWN', `Upstream HTTP 404 at ${url}`, {
        details: { url, status },
      });
    }
    if (status >= 400 && status !== 404) {
      throw new ToolError('UPSTREAM_DOWN', `Upstream HTTP ${status} at ${url}`, {
        details: { url, status },
      });
    }

    const headersOut: Record<string, string> = {};
    for (const [k, v] of Object.entries(res.headers)) {
      if (typeof v === 'string') headersOut[k] = v;
      else if (Array.isArray(v)) headersOut[k] = v.join(', ');
    }

    return { status, headers: headersOut, body: buf };
  } catch (err) {
    if (err instanceof ToolError) throw err;
    if (attempt < MAX_RETRIES) {
      await sleep(jitteredBackoff(attempt));
      return doRequestWithRetries(url, options, attempt + 1);
    }
    throw new ToolError('UPSTREAM_DOWN', `Network failure on ${url}`, { cause: err });
  }
}

/**
 * Fetch with politeness + retry. Returns raw status/body for the caller to
 * decode.
 *
 * The function holds the per-host slot only for the duration of the *first*
 * attempt; retry backoff happens outside the slot so we don't artificially
 * block other hosts during waits.
 */
export async function fetch(url: string, options: FetchOptions = {}): Promise<FetchResult> {
  const parsed = new URL(url);

  // Inflight dedupe: identical GETs collapse to one fetch.
  if ((options.method ?? 'GET') === 'GET') {
    const racing = inflightUrls.get(url);
    if (racing) return racing;
  }

  const promise = (async () => {
    await acquireHostSlot(parsed.host);
    return doRequestWithRetries(url, options, 0);
  })();

  if ((options.method ?? 'GET') === 'GET') {
    inflightUrls.set(url, promise);
    promise.finally(() => {
      inflightUrls.delete(url);
    });
  }
  return promise;
}

/** Convenience: fetch and decode as UTF-8 text. */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const res = await fetch(url, options);
  return res.body.toString('utf8');
}

/** Convenience: fetch a binary buffer (used for CSV-with-BOM or XML-with-explicit-encoding). */
export async function fetchBuffer(url: string, options: FetchOptions = {}): Promise<Buffer> {
  const res = await fetch(url, options);
  return res.body;
}

/** Test helper: drop in-memory state. Never call in production code. */
export function _resetHttpStateForTests(): void {
  hostQueues.clear();
  inflightUrls.clear();
}

export const USER_AGENT_FOR_TESTS = USER_AGENT;
