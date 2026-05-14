/**
 * Tool: `belex_get_quote` — latest quote for a single symbol.
 */

import type { z } from 'zod';
import { SymbolInput, type Quote } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_get_quote';

export const description =
  'Latest quote (last, OHLCV, change %) for a Belex-listed symbol. Cache TTL is 60 seconds.';

export const inputSchema = SymbolInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = Quote;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { symbol: input.symbol });
    try {
      return await cache.remember(key, TTL.QUOTE_MS, () => belex.getQuote(input.symbol));
    } catch (err) {
      throw toToolError(err, `Failed to fetch quote for ${input.symbol}`);
    }
  };
}
