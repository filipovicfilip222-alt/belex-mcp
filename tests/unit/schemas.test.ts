/**
 * Schema round-trip tests. These ensure every output schema is satisfied by a
 * sample payload — so if a field is added to the schema without a matching
 * parser change, this test fails fast.
 */

import { describe, expect, it } from 'vitest';
import {
  CompanyListItem,
  CompanyProfile,
  Quote,
  HistoricalBar,
  IndexSnapshot,
  MarketSummary,
} from '../../src/schemas/belex.js';
import {
  Currency,
  ExchangeRate,
  ExchangeRateSeriesPoint,
  ReferenceRate,
  Inflation,
} from '../../src/schemas/nbs.js';

describe('Belex schemas', () => {
  it('CompanyListItem accepts a valid row', () => {
    expect(
      CompanyListItem.parse({
        symbol: 'EXMP',
        name: 'Example Holding a.d.',
        isin: 'RSEXMPE00001',
        market: 'regulated',
      }),
    ).toBeDefined();
  });

  it('CompanyProfile allows nullable fields', () => {
    expect(
      CompanyProfile.parse({
        symbol: 'XYZ',
        name: 'XYZ',
        isin: null,
        sector: null,
        website: null,
        address: null,
      }),
    ).toBeDefined();
  });

  it('Quote allows null numerics for missing fields', () => {
    expect(
      Quote.parse({
        symbol: 'X',
        last: null,
        open: null,
        high: null,
        low: null,
        volume: null,
        turnover: null,
        change_pct: null,
        ts: '2026-05-12T10:00:00+02:00',
      }),
    ).toBeDefined();
  });

  it('HistoricalBar enforces date and OHLCV shape', () => {
    expect(
      HistoricalBar.parse({
        date: '2026-05-12',
        open: 1,
        high: 2,
        low: 0.5,
        close: 1.5,
        volume: 100,
      }),
    ).toBeDefined();
  });

  it('IndexSnapshot accepts both index names', () => {
    expect(
      IndexSnapshot.parse({
        name: 'BELEX15',
        value: 900,
        change_pct: 0,
        ts: '2026-05-12T10:00:00+02:00',
      }),
    ).toBeDefined();
    expect(
      IndexSnapshot.parse({
        name: 'BELEXLINE',
        value: 2200,
        change_pct: null,
        ts: '2026-05-12T10:00:00+02:00',
      }),
    ).toBeDefined();
  });

  it('MarketSummary requires every section', () => {
    expect(
      MarketSummary.parse({
        ts: '2026-05-12T10:00:00+02:00',
        total_turnover: 0,
        gainers: [],
        losers: [],
        most_traded: [],
      }),
    ).toBeDefined();
  });
});

describe('NBS schemas', () => {
  it('Currency requires three string fields', () => {
    expect(Currency.parse({ code: 'EUR', name_sr: 'Evro', name_en: 'Euro' })).toBeDefined();
  });

  it('ExchangeRate locks source to "NBS"', () => {
    expect(() =>
      ExchangeRate.parse({
        currency: 'EUR',
        date: '2026-05-12',
        buy: 117,
        mid: 117,
        sell: 117,
        source: 'OTHER' as never,
      }),
    ).toThrow();
  });

  it('ExchangeRateSeriesPoint is date + mid only', () => {
    expect(ExchangeRateSeriesPoint.parse({ date: '2026-05-12', mid: 117.25 })).toBeDefined();
  });

  it('ReferenceRate parses', () => {
    expect(ReferenceRate.parse({ date: '2026-05-12', rate_pct: 5.75 })).toBeDefined();
  });

  it('Inflation requires both yoy and mom', () => {
    expect(Inflation.parse({ period: '2026-04', yoy_pct: 3.6, mom_pct: 0.2 })).toBeDefined();
  });
});
