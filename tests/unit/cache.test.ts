import { describe, expect, it, vi } from 'vitest';
import { TTL, cacheKey, createCache } from '../../src/lib/cache.js';

describe('cacheKey', () => {
  it('produces the same key regardless of arg ordering', () => {
    expect(cacheKey('tool', { a: 1, b: 2 })).toBe(cacheKey('tool', { b: 2, a: 1 }));
  });

  it('separates by tool name', () => {
    expect(cacheKey('a', { x: 1 })).not.toBe(cacheKey('b', { x: 1 }));
  });

  it('treats different values as different keys', () => {
    expect(cacheKey('t', { x: 1 })).not.toBe(cacheKey('t', { x: 2 }));
  });
});

describe('createCache', () => {
  it('stores and retrieves values', () => {
    const c = createCache();
    c.set('k', 42, 1000);
    expect(c.get<number>('k')).toBe(42);
  });

  it('respects TTL', async () => {
    // lru-cache uses performance.now(), which vitest fake timers don't mock
    // by default. A real short wait is reliable here.
    const c = createCache();
    c.set('k', 'hello', 50);
    expect(c.get<string>('k')).toBe('hello');
    await new Promise((r) => setTimeout(r, 80));
    expect(c.get<string>('k')).toBeUndefined();
  });

  it('remember calls loader only once for the same key', async () => {
    const c = createCache();
    const loader = vi.fn(async () => 'loaded');
    const a = c.remember('k', 1000, loader);
    const b = c.remember('k', 1000, loader);
    const [r1, r2] = await Promise.all([a, b]);
    expect(r1).toBe('loaded');
    expect(r2).toBe('loaded');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('remember refetches after TTL expiry', async () => {
    const c = createCache();
    let calls = 0;
    const loader = async () => ++calls;
    expect(await c.remember('k', 50, loader)).toBe(1);
    await new Promise((r) => setTimeout(r, 80));
    expect(await c.remember('k', 50, loader)).toBe(2);
  });

  it('clear empties everything', async () => {
    const c = createCache();
    await c.remember('k', 1000, async () => 'x');
    c.clear();
    expect(c.get('k')).toBeUndefined();
    expect(c.size()).toBe(0);
  });
});

describe('TTL constants', () => {
  it('are all positive integers', () => {
    for (const v of Object.values(TTL)) {
      expect(v).toBeGreaterThan(0);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('match documented values', () => {
    expect(TTL.QUOTE_MS).toBe(60_000);
    expect(TTL.INDEX_MS).toBe(60_000);
    expect(TTL.HISTORICAL_MS).toBe(24 * 60 * 60_000);
    expect(TTL.EXCHANGE_RATE_MS).toBe(6 * 60 * 60_000);
    expect(TTL.PROFILE_MS).toBe(7 * 24 * 60 * 60_000);
  });
});
