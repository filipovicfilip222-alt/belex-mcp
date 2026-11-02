/**
 * Tool: `nbs_get_exchange_rate_series` — daily official middle rates across a range.
 */

import type { z } from 'zod';
import { ExchangeRateSeriesInput, type ExchangeRateSeriesPoint } from '../../schemas/nbs.js';
import * as nbs from '../../clients/nbsClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError, ToolError } from '../../lib/errors.js';
import { parseIsoDate } from '../../lib/time.js';

export const name = 'nbs_get_exchange_rate_series';

export const description =
  'Series of official NBS middle rates for one currency across a date range. Skips weekends and holidays (non-publication days).';

export const inputSchema = ExchangeRateSeriesInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = ExchangeRateSeriesPoint[];

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);

    const a = parseIsoDate(input.from);
    const b = parseIsoDate(input.to);
    if (Date.UTC(a.y, a.m - 1, a.d) > Date.UTC(b.y, b.m - 1, b.d)) {
      throw new ToolError(
        'INVALID_INPUT',
        `"from" (${input.from}) is after "to" (${input.to})`,
      );
    }

    const key = cacheKey(name, {
      currency: input.currency,
      from: input.from,
      to: input.to,
    });
    try {
      return await cache.remember(key, TTL.EXCHANGE_RATE_MS, () =>
        nbs.getExchangeRateSeries(input.currency, input.from, input.to),
      );
    } catch (err) {
      throw toToolError(
        err,
        `Failed to fetch NBS rate series for ${input.currency} [${input.from}..${input.to}]`,
      );
    }
  };
}
