/**
 * Tool: `belex_get_company_profile` — single-symbol profile.
 */

import type { z } from 'zod';
import { SymbolInput, type CompanyProfile } from '../../schemas/belex.js';
import * as belex from '../../clients/belexClient.js';
import { TTL, cacheKey, type MemoCache } from '../../lib/cache.js';
import { toToolError } from '../../lib/errors.js';

export const name = 'belex_get_company_profile';

export const description =
  'Fetch the profile of a Belex-listed company by ticker symbol (name, ISIN, sector, website, address).';

export const inputSchema = SymbolInput;

export type Input = z.infer<typeof inputSchema>;
export type Output = CompanyProfile;

export function makeHandler(cache: MemoCache) {
  return async function handle(rawInput: unknown): Promise<Output> {
    const input = inputSchema.parse(rawInput);
    const key = cacheKey(name, { symbol: input.symbol });
    try {
      return await cache.remember(key, TTL.PROFILE_MS, () => belex.getCompanyProfile(input.symbol));
    } catch (err) {
      throw toToolError(err, `Failed to fetch profile for ${input.symbol}`);
    }
  };
}
