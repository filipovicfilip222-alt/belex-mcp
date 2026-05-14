/**
 * Tool: `belex_get_index_constituents` — instruments composing an index.
 */

import type { z } from 'zod';
import { IndexInput, type IndexConstituent } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_get_index_constituents';

export const description =
  'Constituent symbols of a Belex index (BELEX15 or BELEXLINE). Includes weight percent when published.';

export const inputSchema = IndexInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = IndexConstituent[];

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { name: input.name });
    try {
      return await cache.remember(key, TTL.PROFILE_MS, () =>
        belex.getIndexConstituents(input.name),
      );
    } catch (err) {
      throw toToolError(err, `Failed to fetch constituents of ${input.name}`);
    }
  };
}
