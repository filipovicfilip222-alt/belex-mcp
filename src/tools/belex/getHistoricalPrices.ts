/**
 * Tool: `belex_get_historical_prices` — daily OHLCV bars for roughly the last
 * 20 trading days, filtered to a date range.
 */

import type { z } from 'zod';
import { HistoricalPricesInput, type HistoricalBar } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError, ToolError } from '../../lib/errors.js';
import { parseIsoDate } from '../../lib/time.js';

export const name = 'belex_get_historical_prices';

export const description =
  'Daily OHLCV bars for a Belex-listed symbol for roughly the last 20 trading days, filtered to [from, to]. Older ranges return an empty array. Returns ascending bars.';

export const inputSchema = HistoricalPricesInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = HistoricalBar[];

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);

    // Strict cross-field check: from <= to. Zod can't express this cleanly.
    const a = parseIsoDate(input.from);
    const b = parseIsoDate(input.to);
    if (Date.UTC(a.y, a.m - 1, a.d) > Date.UTC(b.y, b.m - 1, b.d)) {
      throw new ToolError(
        'INVALID_INPUT',
        `"from" (${input.from}) is after "to" (${input.to})`,
      );
    }

    const key = cacheKey(name, {
      symbol: input.symbol,
      from: input.from,
      to: input.to,
    });
    try {
      return await cache.remember(key, TTL.HISTORICAL_MS, () =>
        belex.getHistoricalPrices(input.symbol, input.from, input.to),
      );
    } catch (err) {
      throw toToolError(
        err,
        `Failed to fetch historical prices for ${input.symbol} [${input.from}..${input.to}]`,
      );
    }
  };
}
