/**
 * Thin wrapper around `lru-cache` keyed by `(tool, args)`.
 *
 * See ADR 0002. One in-process cache; no Redis. TTLs are content-type-specific
 * so callers don't all share the same TTL.
 */

import { LRUCache } from 'lru-cache';

/** TTL presets in milliseconds. */
export const TTL = {
  /** Live quote / index value — must be fresh within a session. */
  QUOTE_MS: 60_000,
  INDEX_MS: 60_000,
  /** End-of-day bars rarely change after publication. */
  HISTORICAL_MS: 24 * 60 * 60_000,
  /** NBS publishes once a day; 6h covers re-publications. */
  EXCHANGE_RATE_MS: 6 * 60 * 60_000,
  /** Company profile / currency list — practically static. */
  PROFILE_MS: 7 * 24 * 60 * 60_000,
  CURRENCY_LIST_MS: 7 * 24 * 60 * 60_000,
} as const;

/** Stable cache key from a tool name plus its arguments. */
export function cacheKey(tool: string, args: Readonly<Record<string, unknown>> = {}): string {
  const keys = Object.keys(args).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of keys) {
    normalized[k] = args[k];
  }
  return `${tool}:${JSON.stringify(normalized)}`;
}

export interface MemoCache {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, ttlMs: number): void;
  /** Returns cached value if present; otherwise calls `loader`, caches, and returns. */
  remember<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T>;
  /** Clear all entries; primarily for tests. */
  clear(): void;
  size(): number;
}

export interface CacheOptions {
  /** Hard cap on number of entries. Default 500. */
  max?: number;
}

/**
 * Create a fresh in-process cache. The MCP server creates exactly one of these
 * at startup; tests can create their own to avoid leaking state between cases.
 */
export function createCache(options: CacheOptions = {}): MemoCache {
  // `lru-cache` requires the value type to extend `{}`. We store anything as
  // an opaque box; callers cast on the way in/out.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lru = new LRUCache<string, any>({
    max: options.max ?? 500,
    ttlAutopurge: false,
  });

  // Promise dedupe: if two callers race for the same key, the second one
  // awaits the first one's loader rather than firing a second fetch.
  const inflight = new Map<string, Promise<unknown>>();

  return {
    get<T>(key: string): T | undefined {
      return lru.get(key) as T | undefined;
    },
    set<T>(key: string, value: T, ttlMs: number): void {
      lru.set(key, value, { ttl: ttlMs });
    },
    async remember<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
      const hit = lru.get(key) as T | undefined;
      if (hit !== undefined) return hit;

      const racing = inflight.get(key);
      if (racing) return racing as Promise<T>;

      const promise = (async () => {
        try {
          const value = await loader();
          lru.set(key, value, { ttl: ttlMs });
          return value;
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, promise);
      return promise;
    },
    clear(): void {
      lru.clear();
      inflight.clear();
    },
    size(): number {
      return lru.size;
    },
  };
}
