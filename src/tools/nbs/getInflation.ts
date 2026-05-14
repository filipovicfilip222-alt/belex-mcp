/**
 * Tool: `nbs_get_inflation` — CPI year-on-year and month-on-month.
 */

import type { z } from 'zod';
import { InflationInput, type Inflation } from '../../schemas/nbs.js';
import * as nbs from '../../clients/nbsClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'nbs_get_inflation';

export const description =
  'Year-on-year and month-on-month CPI as published by NBS. Defaults to the latest available period.';

export const inputSchema = InflationInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = Inflation;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const period = input.period ?? 'latest';
    const key = cacheKey(name, { period });
    try {
      return await cache.remember(key, TTL.EXCHANGE_RATE_MS, () => nbs.getInflation(period));
    } catch (err) {
      throw toToolError(err, 'Failed to fetch NBS inflation data');
    }
  };
}
