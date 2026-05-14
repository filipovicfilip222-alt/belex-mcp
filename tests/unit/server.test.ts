/**
 * Server-level smoke test: every tool documented in §3 of the project docs
 * is actually registered.
 */

import { describe, expect, it } from 'vitest';
import { TOOL_NAMES } from '../../src/server.js';

describe('tool registration', () => {
  it('registers all 12 v0.1 tools', () => {
    expect(TOOL_NAMES).toEqual(
      expect.arrayContaining([
        'belex_list_companies',
        'belex_get_company_profile',
        'belex_get_quote',
        'belex_get_historical_prices',
        'belex_get_index',
        'belex_get_index_constituents',
        'belex_get_market_summary',
        'nbs_list_currencies',
        'nbs_get_exchange_rate',
        'nbs_get_exchange_rate_series',
        'nbs_get_reference_rate',
        'nbs_get_inflation',
      ]),
    );
    expect(TOOL_NAMES).toHaveLength(12);
  });

  it('every tool name is namespaced (belex_ or nbs_)', () => {
    for (const name of TOOL_NAMES) {
      expect(name).toMatch(/^(belex|nbs)_/);
    }
  });
});
