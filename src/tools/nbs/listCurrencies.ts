/**
 * Tool: `nbs_list_currencies` — currencies NBS publishes an official middle rate for.
 */

import { z } from 'zod';
import * as nbs from '../../clients/nbsClient.js';
import type { Currency } from '../../schemas/nbs.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'nbs_list_currencies';

export const description =
  'List currencies for which the National Bank of Serbia (NBS) publishes a daily official middle rate.';

export const inputSchema = z.object({}).strict();

export type Input = z.infer<typeof inputSchema>;
export type Output = z.infer<typeof Currency>[];

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    inputSchema.parse(rawInput ?? {});
    const key = cacheKey(name);
    try {
      return await cache.remember(key, TTL.CURRENCY_LIST_MS, () => nbs.listCurrencies());
    } catch (err) {
      throw toToolError(err, 'Failed to list NBS currencies');
    }
  };
}
