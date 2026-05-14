/**
 * Belex integration tests. These hit the live site and are SKIPPED by default.
 *
 * Run them with:
 *   npm run test:integration
 *
 * Their purpose is twofold:
 *   1. Verify, once per release, that the live shape still matches our parser.
 *   2. Surface the kind of "Belex changed the page" failure that fixture tests
 *      cannot see.
 */

import { describe, expect, it } from 'vitest';
import * as belex from '../../src/clients/belexClient.js';

const RUN = process.env.RUN_INTEGRATION === '1';

describe.skipIf(!RUN)('Belex live', () => {
  it('lists at least 10 companies', async () => {
    const list = await belex.listCompanies();
    expect(list.length).toBeGreaterThan(10);
    for (const row of list.slice(0, 3)) {
      expect(row.symbol).toMatch(/^[A-Z0-9]{2,8}$/);
    }
  }, 30_000);

  it('returns a BELEX15 value', async () => {
    const idx = await belex.getIndex('BELEX15');
    expect(idx.value).toBeGreaterThan(0);
  }, 30_000);
});
