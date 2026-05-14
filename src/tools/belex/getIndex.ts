/**
 * Tool: `belex_get_index` — current value of BELEX15 or BELEXLINE.
 */

import type { z } from 'zod';
import { IndexInput, type IndexSnapshot } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_get_index';

export const description =
  'Current value and percent change for a Belex index (BELEX15 or BELEXLINE). Cache TTL is 60 seconds.';

export const inputSchema = IndexInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = IndexSnapshot;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { name: input.name });
    try {
      return await cache.remember(key, TTL.INDEX_MS, () => belex.getIndex(input.name));
    } catch (err) {
      throw toToolError(err, `Failed to fetch index ${input.name}`);
    }
  };
}
