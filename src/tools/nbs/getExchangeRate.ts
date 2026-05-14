/**
 * Tool: `nbs_get_exchange_rate` — official mid/buy/sell rate against RSD.
 */

import type { z } from 'zod';
import { ExchangeRateInput, type ExchangeRate } from '../../schemas/nbs.js';
import * as nbs from '../../clients/nbsClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'nbs_get_exchange_rate';

export const description =
  'Official NBS exchange rate (buy / mid / sell, against RSD) for a currency on a given date. Defaults to the most recent published rate.';

export const inputSchema = ExchangeRateInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = ExchangeRate;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { currency: input.currency, date: input.date ?? '_latest' });
    try {
      return await cache.remember(key, TTL.EXCHANGE_RATE_MS, () =>
        nbs.getExchangeRate(input.currency, input.date),
      );
    } catch (err) {
      throw toToolError(err, `Failed to fetch NBS rate for ${input.currency}`);
    }
  };
}
