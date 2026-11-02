/**
 * Parser tests for the NBS client.
 *
 * Fixtures under fixtures/nbs/ are synthetic: they mirror the table
 * structure of the NBS pages (checked on 2026-05-14), with invented rates.
 * Tests do not hit the network.
 *
 * Note: the old XML endpoint is decommissioned; parseRatesXml is gone.
 * Exchange rates are now scraped from webappcenter.nbs.rs HTML.
 */

import { describe, expect, it, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { parseMiddleRateHtml } from '../../src/clients/nbsClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FIXTURES = resolve(__dirname, '../../fixtures/nbs');
const read = (name: string) => readFileSync(resolve(FIXTURES, name), 'utf8');

vi.mock('../../src/lib/http.js', () => ({
  fetchText: vi.fn(),
  fetch: vi.fn(),
  fetchBuffer: vi.fn(),
  _resetHttpStateForTests: vi.fn(),
  USER_AGENT_FOR_TESTS: 'belex-mcp/test',
}));

import * as http from '../../src/lib/http.js';
import * as nbs from '../../src/clients/nbsClient.js';

const mockedFetchText = vi.mocked(http.fetchText);

beforeEach(() => {
  mockedFetchText.mockReset();
});

// ---------- parseMiddleRateHtml ----------

describe('parseMiddleRateHtml', () => {
  it('parses the four-row CurrentMiddleRate fixture', () => {
    const rows = parseMiddleRateHtml(read('rates_middle_rate.html'));
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ code: 'EUR', mid: 110, date: '2026-05-14' });
    expect(rows[1]).toMatchObject({ code: 'USD', mid: 100.5, date: '2026-05-14' });
  });

  it('applies unit multiplier: HUF mid = 2875.50 / 100 = 28.755', () => {
    const rows = parseMiddleRateHtml(read('rates_middle_rate.html'));
    const huf = rows.find((r) => r.code === 'HUF');
    expect(huf).toBeDefined();
    expect(huf!.mid).toBeCloseTo(28.755, 4);
  });

  it('returns empty array for empty HTML', () => {
    expect(parseMiddleRateHtml('')).toEqual([]);
  });
});

// ---------- listCurrencies ----------

describe('listCurrencies', () => {
  it('lists all currencies in the CurrentMiddleRate page', async () => {
    mockedFetchText.mockResolvedValueOnce(read('rates_middle_rate.html'));
    const list = await nbs.listCurrencies();
    expect(list.map((c) => c.code)).toEqual(['EUR', 'USD', 'CHF', 'HUF']);
  });
});

// ---------- getExchangeRate ----------

describe('getExchangeRate', () => {
  it('returns mid rate for USD with buy/sell null', async () => {
    mockedFetchText.mockResolvedValueOnce(read('rates_middle_rate.html'));
    const rate = await nbs.getExchangeRate('USD');
    expect(rate).toEqual({
      currency: 'USD',
      date: '2026-05-14',
      buy: null,
      mid: 100.5,
      sell: null,
      source: 'NBS',
    });
  });

  it('returns mid rate for EUR', async () => {
    mockedFetchText.mockResolvedValueOnce(read('rates_middle_rate.html'));
    const rate = await nbs.getExchangeRate('EUR');
    expect(rate.currency).toBe('EUR');
    expect(rate.mid).toBe(110);
    expect(rate.buy).toBeNull();
    expect(rate.sell).toBeNull();
  });

  it('NOT_FOUND when currency is not published', async () => {
    mockedFetchText.mockResolvedValueOnce(read('rates_middle_rate.html'));
    await expect(nbs.getExchangeRate('XYZ')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('NOT_FOUND when HTML body is empty (weekend / holiday)', async () => {
    mockedFetchText.mockResolvedValueOnce('');
    await expect(nbs.getExchangeRate('EUR', '2026-05-10')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

// ---------- getReferenceRate ----------

describe('getReferenceRate', () => {
  it('extracts the reference rate percentage from the Cyrillic-header page', async () => {
    mockedFetchText.mockResolvedValueOnce(read('reference_rate.html'));
    const r = await nbs.getReferenceRate();
    expect(r.rate_pct).toBe(4.25);
    expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ---------- getInflation ----------

describe('getInflation', () => {
  it('always throws UPSTREAM_DOWN (deferred to v0.2)', async () => {
    await expect(nbs.getInflation()).rejects.toMatchObject({ code: 'UPSTREAM_DOWN' });
  });

  it('throws UPSTREAM_DOWN even when a period is specified', async () => {
    await expect(nbs.getInflation('2026-04')).rejects.toMatchObject({ code: 'UPSTREAM_DOWN' });
  });
});
