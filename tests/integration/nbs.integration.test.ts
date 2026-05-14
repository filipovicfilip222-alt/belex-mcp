/**
 * NBS integration tests. Skipped unless RUN_INTEGRATION=1.
 */

import { describe, expect, it } from 'vitest';
import * as nbs from '../../src/clients/nbsClient.js';

const RUN = process.env.RUN_INTEGRATION === '1';

describe.skipIf(!RUN)('NBS live', () => {
  it('publishes a mid-rate for EUR today', async () => {
    const rate = await nbs.getExchangeRate('EUR');
    expect(rate.mid).toBeGreaterThan(50); // EUR/RSD is consistently > 100 in modern history
    expect(rate.source).toBe('NBS');
  }, 30_000);

  it('lists at least 10 currencies', async () => {
    const list = await nbs.listCurrencies();
    expect(list.length).toBeGreaterThan(10);
    expect(list.find((c) => c.code === 'EUR')).toBeDefined();
  }, 30_000);
});
