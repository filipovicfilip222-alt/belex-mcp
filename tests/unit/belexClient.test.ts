/**
 * Parser tests for the Belex client.
 *
 * Fixtures under fixtures/belex/ are synthetic: they mirror the table
 * structure of the bgdx.rs pages (checked on 2026-05-14), with invented
 * issuers, tickers and values. Tests do not hit the network.
 */

import { describe, expect, it, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import { parseDecimal, parsePercent } from '../../src/clients/belexClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FIXTURES = resolve(__dirname, '../../fixtures/belex');

const readFixture = (name: string) => readFileSync(resolve(FIXTURES, name), 'utf8');

vi.mock('../../src/lib/http.js', () => ({
  fetchText: vi.fn(),
  fetch: vi.fn(),
  fetchBuffer: vi.fn(),
  _resetHttpStateForTests: vi.fn(),
  USER_AGENT_FOR_TESTS: 'belex-mcp/test',
}));

import * as http from '../../src/lib/http.js';
import * as belex from '../../src/clients/belexClient.js';

const mockedFetchText = vi.mocked(http.fetchText);

beforeEach(() => {
  mockedFetchText.mockReset();
});

// ---------- Helpers ----------

describe('parseDecimal', () => {
  it('parses Serbian-style 1.234,56', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
  });
  it('parses US-style 1,234.56', () => {
    expect(parseDecimal('1,234.56')).toBe(1234.56);
  });
  it('handles bare integers', () => {
    expect(parseDecimal('15430')).toBe(15430);
  });
  it('returns null for unparseable strings', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal(null)).toBeNull();
    expect(parseDecimal('not a number')).toBeNull();
  });
  it('strips RSD currency suffix and spaces', () => {
    expect(parseDecimal('RSD 1.234,50')).toBe(1234.5);
  });
});

describe('parsePercent', () => {
  it('handles trailing %', () => {
    expect(parsePercent('+0,37%')).toBe(0.37);
    expect(parsePercent('-1,75 %')).toBe(-1.75);
  });
  it('handles "0,37% 5 RSD" change-cell format — takes only the percent part', () => {
    expect(parsePercent('0,37% 5 RSD')).toBe(0.37);
  });
  it('returns null on garbage', () => {
    expect(parsePercent('n/a')).toBeNull();
  });
});

// ---------- listCompanies ----------

describe('listCompanies', () => {
  it('fetches all three segments and merges results', async () => {
    mockedFetchText
      .mockResolvedValueOnce(readFixture('prime_listing.html'))
      .mockResolvedValueOnce(readFixture('open_market.html'))
      .mockResolvedValueOnce(readFixture('mtp_listing.html'));

    const list = await belex.listCompanies();
    expect(list).toHaveLength(4);
    // Name comes from the title attribute on the symbol link
    expect(list.find((r) => r.symbol === 'EXMP')).toMatchObject({
      symbol: 'EXMP',
      name: 'Example Holding a.d. Beograd',
      isin: null, // not available on listing pages
      market: 'regulated',
    });
    expect(list.find((r) => r.symbol === 'TSTM')?.market).toBe('mtp');
  });

  it('filters by market=mtp — fetches only MTP page', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('mtp_listing.html'));
    const mtp = await belex.listCompanies('mtp');
    expect(mtp).toHaveLength(1);
    expect(mtp[0].symbol).toBe('TSTM');
    expect(mockedFetchText).toHaveBeenCalledTimes(1);
  });

  it('filters by market=regulated — fetches prime + open, not mtp', async () => {
    mockedFetchText
      .mockResolvedValueOnce(readFixture('prime_listing.html'))
      .mockResolvedValueOnce(readFixture('open_market.html'));
    const reg = await belex.listCompanies('regulated');
    expect(reg.every((r) => r.market === 'regulated')).toBe(true);
    expect(mockedFetchText).toHaveBeenCalledTimes(2);
  });
});

// ---------- getCompanyProfile ----------

describe('getCompanyProfile', () => {
  it('parses name, isin, sector, website from the detail page', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('company_detail_exmp.html'));
    const profile = await belex.getCompanyProfile('EXMP');
    expect(profile).toEqual({
      symbol: 'EXMP',
      name: 'Example Holding a.d. Beograd',
      isin: 'RSEXMPE00001',
      sector: 'Manufacturing',
      website: 'https://example.com',
      address: null,
    });
  });

  it('throws NOT_FOUND on empty body', async () => {
    mockedFetchText.mockResolvedValueOnce('');
    await expect(belex.getCompanyProfile('XYZ')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

// ---------- getQuote ----------

describe('getQuote', () => {
  it('parses price, change, ohlcv from the daily data table', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('company_detail_exmp.html'));
    const q = await belex.getQuote('EXMP');
    expect(q.symbol).toBe('EXMP');
    expect(q.last).toBe(2345.6);
    expect(q.open).toBe(2330);
    expect(q.high).toBe(2350);
    expect(q.low).toBe(2320);
    expect(q.volume).toBe(4321);
    expect(q.turnover).toBe(10135338);
    expect(q.change_pct).toBe(1.25);
    expect(q.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

// ---------- getHistoricalPrices ----------

describe('getHistoricalPrices', () => {
  it('parses OHLCV from 14-column data rows, filters by date range', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('historical_exmp.html'));
    const bars = await belex.getHistoricalPrices('EXMP', '2026-05-10', '2026-05-12');
    expect(bars).toHaveLength(3);
    // Sorted ascending by date
    expect(bars.map((b) => b.date)).toEqual(['2026-05-10', '2026-05-11', '2026-05-12']);
    // Col mapping: Date(0) Close(1) Arrow(2) %Change(3) Volume(4) Turnover(5) Open(6) Low(7) High(8)
    expect(bars[0]).toEqual({
      date: '2026-05-10',
      open: 2340,
      high: 2345,
      low: 2310,
      close: 2330,
      volume: 2500,
    });
    expect(bars[2]).toEqual({
      date: '2026-05-12',
      open: 2330,
      high: 2350,
      low: 2320,
      close: 2345,
      volume: 4321,
    });
  });

  it('returns empty array when date range excludes all rows', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('historical_exmp.html'));
    const bars = await belex.getHistoricalPrices('EXMP', '2025-01-01', '2025-01-31');
    expect(bars).toHaveLength(0);
  });
});

// ---------- getIndex ----------

describe('getIndex', () => {
  it('parses value and change_pct from the daily data table', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('index_belex15.html'));
    const idx = await belex.getIndex('BELEX15');
    expect(idx.name).toBe('BELEX15');
    expect(idx.value).toBe(987.65);
    expect(idx.change_pct).toBe(0.5);
  });
});

// ---------- getIndexConstituents ----------

describe('getIndexConstituents', () => {
  it('parses symbol from col 1 and weight from last col of basket table', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('index_constituents_belex15.html'));
    const list = await belex.getIndexConstituents('BELEX15');
    expect(list).toHaveLength(3);
    expect(list[0]).toEqual({ symbol: 'EXMP', weight_pct: 18.75 });
    expect(list[1]).toEqual({ symbol: 'SMPL', weight_pct: 15.5 });
  });
});

// ---------- getMarketSummary ----------

describe('getMarketSummary', () => {
  it('collects gainers, losers, and most-traded across all tables', async () => {
    mockedFetchText.mockResolvedValueOnce(readFixture('market_summary.html'));
    const sum = await belex.getMarketSummary();

    // Gainers: rows with positive %change, sorted desc
    expect(sum.gainers).toEqual([
      { symbol: 'TSTM', change_pct: 4.8 },
      { symbol: 'EXMP', change_pct: 1.25 },
    ]);
    // Losers: rows with negative %change, sorted asc
    expect(sum.losers).toEqual([
      { symbol: 'FOO1', change_pct: -3.2 },
      { symbol: 'BAR2', change_pct: -1.75 },
      { symbol: 'SMPL', change_pct: -0.6 },
    ]);
    // Most traded: sorted desc by turnover (no duplicates)
    expect(sum.most_traded[0]).toEqual({ symbol: 'EXMP', turnover: 10135338 });
    expect(sum.most_traded[1]).toEqual({ symbol: 'SMPL', turnover: 7680000 });
    // Total turnover = sum of all unique rows' turnovers
    expect(sum.total_turnover).toBe(380000 + 10135338 + 400000 + 180000 + 7680000);
    expect(sum.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
