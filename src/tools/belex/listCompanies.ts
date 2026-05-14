/**
 * Tool: `belex_list_companies` — list instruments listed on Belex.
 */

import type { z } from 'zod';
import { ListCompaniesInput, type CompanyListItem } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_list_companies';

export const description =
  'List instruments listed on the Belgrade Stock Exchange. Optionally filter by market segment.';

export const inputSchema = ListCompaniesInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = CompanyListItem[];

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, input as Record<string, unknown>);
    try {
      return await cache.remember(key, TTL.PROFILE_MS, () => belex.listCompanies(input.market));
    } catch (err) {
      throw toToolError(err, 'Failed to list Belex companies');
    }
  };
}
