/**
 * Tool: `belex_get_market_summary` — daily summary (turnover, top movers).
 */

import { z } from 'zod';
import * as belex from '../../clients/belexClient.js';
import type { MarketSummary } from '../../schemas/belex.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_get_market_summary';

export const description =
  'End-of-day Belex market summary: total turnover, top gainers, top losers, most-traded instruments.';

export const inputSchema = z.object({}).strict();

export type Input = z.infer<typeof inputSchema>;
export type Output = z.infer<typeof MarketSummary>;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    inputSchema.parse(rawInput ?? {});
    const key = cacheKey(name);
    try {
      return await cache.remember(key, TTL.INDEX_MS, () => belex.getMarketSummary());
    } catch (err) {
      throw toToolError(err, 'Failed to fetch Belex market summary');
    }
  };
}
