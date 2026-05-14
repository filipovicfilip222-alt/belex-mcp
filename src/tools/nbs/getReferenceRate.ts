/**
 * Tool: `nbs_get_reference_rate` — NBS reference (key policy) rate.
 */

import type { z } from 'zod';
import { ReferenceRateInput, type ReferenceRate } from '../../schemas/nbs.js';
import * as nbs from '../../clients/nbsClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'nbs_get_reference_rate';

export const description =
  'NBS reference (key policy) rate as an annual percentage. If `date` is omitted, returns the currently effective rate.';

export const inputSchema = ReferenceRateInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = ReferenceRate;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { date: input.date ?? '_current' });
    try {
      return await cache.remember(key, TTL.EXCHANGE_RATE_MS, () =>
        nbs.getReferenceRate(input.date),
      );
    } catch (err) {
      throw toToolError(err, 'Failed to fetch NBS reference rate');
    }
  };
}
