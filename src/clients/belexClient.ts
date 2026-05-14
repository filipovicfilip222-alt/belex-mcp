/**
 * Belex (Belgrade Stock Exchange) client.
 *
 * Selectors validated against live bgdx.rs (formerly belex.rs) pages on 2026-05-14.
 * URL patterns confirmed from navigation links on each page.
 */

import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http.js';
import { ToolError } from '../lib/errors.js';
import { toBelgradeIsoString } from '../lib/time.js';
import {
  CompanyListItem,
  type CompanyProfile,
  type HistoricalBar,
  type IndexConstituent,
  type IndexName,
  type IndexSnapshot,
  type MarketSummary,
  type Quote,
  type BelexMarket,
} from '../schemas/belex.js';

// ---------- Endpoint table ----------

const BASE = 'https://bgdx.rs';

export const endpoints = {
  /** Separate pages per market segment — each page has the listed instruments table. */
  listCompaniesPrime: `${BASE}/eng/trgovanje/dnevni/prime/akcije`,
  listCompaniesOpen: `${BASE}/eng/trgovanje/dnevni/open/akcije`,
  listCompaniesMtp: `${BASE}/eng/trgovanje/dnevni/mtp/akcije`,
  /** Per-symbol daily page: quote + profile in one page. */
  companyDetail: (symbol: string) => `${BASE}/eng/trgovanje/hartija/dnevni/${encodeURIComponent(symbol)}`,
  /** Per-symbol historical table: shows last ~20 trading days. */
  historical: (symbol: string) => `${BASE}/eng/trgovanje/istorijski/${encodeURIComponent(symbol)}`,
  /** Index daily page: value, change, turnover. */
  index: (name: IndexName) =>
    name === 'BELEX15'
      ? `${BASE}/eng/trgovanje/indeksi/belex15/dnevni`
      : `${BASE}/eng/trgovanje/indeksi/belexline/dnevni`,
  /** Index basket/composition page: symbol, weight. */
  indexConstituents: (name: IndexName) =>
    name === 'BELEX15'
      ? `${BASE}/eng/trgovanje/indeksi/belex15/korpa`
      : `${BASE}/eng/trgovanje/indeksi/belexline/korpa`,
  /** Gainers/losers page for market summary. */
  aktivnost: `${BASE}/eng/trgovanje/aktivnost/rast`,
} as const;

// ---------- Helpers ----------

/**
 * Parse a Belex-formatted decimal. Belex pages use Serbian locale (1.234,56).
 * Also handles plain integers and values with trailing " RSD".
 */
export function parseDecimal(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const trimmed = raw.replace(/\s|&nbsp;|RSD/g, '').replace(/[^\d.,\-+]/g, '');
  if (!trimmed) return null;

  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const dotCount = (trimmed.match(/\./g) ?? []).length;
  let normalized: string;

  if (commaCount > 0 && dotCount > 0) {
    if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (commaCount === 0 && dotCount === 0) {
    normalized = trimmed;
  } else {
    const sep = commaCount > 0 ? ',' : '.';
    const count = commaCount + dotCount;
    if (count > 1) {
      normalized = trimmed.split(sep).join('');
    } else {
      const parts = trimmed.split(sep);
      const head = parts[0] ?? '';
      const tail = parts[1] ?? '';
      if (tail.length === 3 && head && /^[-+]?\d+$/.test(head)) {
        normalized = head + tail;
      } else if (sep === ',') {
        normalized = trimmed.replace(',', '.');
      } else {
        normalized = trimmed;
      }
    }
  }

  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Parse "+1,23%" / "-0.5 %" -> 1.23 / -0.5. */
export function parsePercent(raw: string | undefined | null): number | null {
  if (!raw) return null;
  // Handle "0,00% 0 RSD" format from change cells — take only the first percent value
  const pctOnly = raw.split('%')[0];
  return parseDecimal(pctOnly);
}

function normalizeDate(raw: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/.exec(raw);
  if (m && m[1] && m[2] && m[3]) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    const y = m[3];
    return `${y}-${mo}-${d}`;
  }
  return null;
}

// ---------- Methods ----------

/**
 * List instruments from all three market segments.
 * Each listing page has a table: Symbol | Price | (arrow) | %Change | Open | High | Low | VWAP | Trans | Volume | Turnover
 * Company name is available as the `title` attribute on the symbol link.
 * ISIN is not available on the listing pages (use getCompanyProfile for ISIN).
 */
export async function listCompanies(market?: BelexMarket): Promise<CompanyListItem[]> {
  const segmentPages: Array<[string, BelexMarket]> = [
    [endpoints.listCompaniesPrime, 'regulated'],
    [endpoints.listCompaniesOpen, 'regulated'],
    [endpoints.listCompaniesMtp, 'mtp'],
  ];

  const rows: CompanyListItem[] = [];
  const seen = new Set<string>();

  for (const [url, seg] of segmentPages) {
    if (market && market !== seg) continue;
    const html = await fetchText(url);
    const $ = cheerio.load(html);
    const table = $('table').first();
    table.find('tr').each((_, tr) => {
      const tds = $(tr).find('td');
      if (tds.length < 2) return;
      const link = $(tds[0]).find('a');
      const symbol = link.text().trim().toUpperCase() || $(tds[0]).text().trim().toUpperCase();
      if (!symbol || seen.has(symbol)) return;
      seen.add(symbol);
      const name = link.attr('title')?.trim() || symbol;
      rows.push(
        CompanyListItem.parse({
          symbol,
          name,
          isin: null,
          market: seg,
        }),
      );
    });
  }

  return rows;
}

/**
 * Company profile: fetched from the per-symbol daily page.
 * Table 1 (Basic data) has label/value rows: Name, Symbol, ISIN, Market, Sector, etc.
 * h2 format: "SYMBOL - Full Name - DD.MM.YYYY."
 */
export async function getCompanyProfile(symbol: string): Promise<CompanyProfile> {
  const url = endpoints.companyDetail(symbol);
  const html = await fetchText(url, { treat404AsEmpty: true });
  if (!html.trim()) {
    throw new ToolError('NOT_FOUND', `Belex has no profile for symbol "${symbol}"`, {
      details: { symbol },
    });
  }
  const $ = cheerio.load(html);

  // Extract label→value pairs from the Basic data table (always the second table on page)
  const fields: Record<string, string> = {};
  $('table').eq(1).find('tr').each((_, tr) => {
    const cells = $(tr).find('th, td');
    if (cells.length >= 2) {
      const label = $(cells[0]).text().trim().toLowerCase();
      const value = $(cells[1]).text().trim();
      if (label && value) fields[label] = value;
    }
  });

  // Name: from the h2 "SYMBOL - Full Name - Date" or from the basic data table
  const h2 = $('h2').first().text().trim();
  const h2Parts = h2.split(' - ');
  const nameFromH2 = h2Parts.length >= 2 ? h2Parts.slice(1, -1).join(' - ').trim() : '';
  const nameFromTable = fields['name of security'] || fields['name'] || '';
  const name = nameFromTable || nameFromH2 || symbol;

  return {
    symbol: symbol.toUpperCase(),
    name,
    isin: fields['isin'] ?? null,
    sector: fields['sector name'] ?? fields['sector'] ?? null,
    website: fields['web site'] ?? fields['website'] ?? null,
    address: fields['address'] ?? fields['seat'] ?? null,
  };
}

/**
 * Latest quote for `symbol`.
 * Table 2 (Daily data) rows: Price, Change ("0,00% 0 RSD"), Volume, Turnover, Open, High, Low, VWAP.
 */
export async function getQuote(symbol: string): Promise<Quote> {
  const url = endpoints.companyDetail(symbol);
  const html = await fetchText(url, { treat404AsEmpty: true });
  if (!html.trim()) {
    throw new ToolError('NOT_FOUND', `Belex has no quote for symbol "${symbol}"`, {
      details: { symbol },
    });
  }
  const $ = cheerio.load(html);

  // Build label→value map from Table 2 (Daily data, 0-indexed table 2)
  const fields: Record<string, string> = {};
  $('table').eq(2).find('tr').each((_, tr) => {
    const cells = $(tr).find('th, td');
    if (cells.length >= 2) {
      const label = $(cells[0]).text().trim().toLowerCase();
      const value = $(cells[1]).text().trim();
      if (label && value) fields[label] = value;
    }
  });

  return {
    symbol: symbol.toUpperCase(),
    last: parseDecimal(fields['price'] ?? null),
    open: parseDecimal(fields['open'] ?? null),
    high: parseDecimal(fields['high'] ?? null),
    low: parseDecimal(fields['low'] ?? null),
    volume: parseDecimal(fields['volume'] ?? null),
    turnover: parseDecimal(fields['turnover'] ?? null),
    // "Change" cell is "0,00% 0 RSD" — extract the percentage
    change_pct: parsePercent(fields['change'] ?? null),
    ts: toBelgradeIsoString(new Date()),
  };
}

/**
 * Historical bars for `symbol`.
 * The page serves the last ~20 trading days regardless of `from`/`to` params.
 * Results are filtered to [from, to] if provided; pass wide ranges to get all available data.
 *
 * Table columns (header has 13, data rows have 14 because of an arrow-image cell):
 * 0=Date, 1=Price/Close, 2=(arrow img), 3=%Change, 4=Volume, 5=Turnover, 6=Open, 7=Low, 8=High
 */
export async function getHistoricalPrices(
  symbol: string,
  from: string,
  to: string,
): Promise<HistoricalBar[]> {
  const url = endpoints.historical(symbol);
  const html = await fetchText(url, { treat404AsEmpty: true });
  if (!html.trim()) {
    throw new ToolError('NOT_FOUND', `No historical data for "${symbol}"`, {
      details: { symbol, from, to },
    });
  }
  const $ = cheerio.load(html);

  // Historical table is the second table on the page (index 1)
  const bars: HistoricalBar[] = [];
  $('table').eq(1).find('tr').each((_, tr) => {
    const tds = $(tr).find('td');
    // Data rows have 14 cells; header rows use <th> and are skipped
    if (tds.length < 9) return;
    const dateRaw = $(tds[0]).text().trim();
    const date = normalizeDate(dateRaw);
    if (!date) return;
    // col 1 = close, col 2 = arrow (skip), col 3 = %change, col 4 = volume,
    // col 5 = turnover, col 6 = open, col 7 = low, col 8 = high
    bars.push({
      date,
      open: parseDecimal($(tds[6]).text()),
      high: parseDecimal($(tds[8]).text()),
      low: parseDecimal($(tds[7]).text()),
      close: parseDecimal($(tds[1]).text()),
      volume: parseDecimal($(tds[4]).text()),
    });
  });

  // Filter to requested range (the page only delivers ~20 days but we respect the filter)
  const filtered = bars.filter((b) => b.date >= from && b.date <= to);
  return filtered.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Index daily snapshot.
 * Table 2 (Daily data) rows: Value, %Change, Change, Turnover, Opening, Daily Max, Daily Min, ...
 */
export async function getIndex(name: IndexName): Promise<IndexSnapshot> {
  const html = await fetchText(endpoints.index(name));
  const $ = cheerio.load(html);

  // Build label→value map from table index 2 (Daily data table)
  const fields: Record<string, string> = {};
  $('table').eq(2).find('tr').each((_, tr) => {
    const cells = $(tr).find('th, td');
    if (cells.length >= 2) {
      const label = $(cells[0]).text().trim().toLowerCase();
      const value = $(cells[1]).text().trim();
      if (label && value) fields[label] = value;
    }
  });

  const value = parseDecimal(fields['value'] ?? null);
  if (value === null) {
    throw new ToolError('UPSTREAM_DOWN', `Could not parse ${name} value`, {
      details: { name },
    });
  }
  return {
    name,
    value,
    change_pct: parsePercent(fields['% change'] ?? fields['change'] ?? null),
    ts: toBelgradeIsoString(new Date()),
  };
}

/**
 * Index basket/constituents.
 * Table columns: Issuer | Symbol | Quantity | FFc | Weight%
 */
export async function getIndexConstituents(name: IndexName): Promise<IndexConstituent[]> {
  const html = await fetchText(endpoints.indexConstituents(name));
  const $ = cheerio.load(html);

  const items: IndexConstituent[] = [];
  $('table').eq(0).find('tr').each((_, tr) => {
    const tds = $(tr).find('td');
    if (tds.length < 2) return;
    // col 0 = Issuer name, col 1 = Symbol, last col = Weight%
    const symbol = $(tds[1]).text().trim().toUpperCase();
    if (!symbol || symbol === 'SYMBOL') return;
    const weight = parsePercent($(tds[tds.length - 1]).text());
    items.push(weight === null ? { symbol } : { symbol, weight_pct: weight });
  });
  return items;
}

/**
 * Market summary: top gainers/losers + total turnover from the aktivnost/rast page.
 * Tables on this page: Issuer(0) Symbol(1) Price(2) Arrow(3) %Change(4) Volume(5) TurnoverRSD(6) ...
 * All rows across all tables are collected, deduped by symbol (first occurrence wins —
 * the "Top Gainers" table appears first so top performers are preserved), then sorted.
 */
export async function getMarketSummary(): Promise<MarketSummary> {
  const html = await fetchText(endpoints.aktivnost);
  const $ = cheerio.load(html);

  let totalTurnover = 0;
  const gainers: { symbol: string; change_pct: number }[] = [];
  const losers: { symbol: string; change_pct: number }[] = [];
  const mostTraded: { symbol: string; turnover: number }[] = [];
  const seen = new Set<string>();

  $('table').each((_, table) => {
    $(table).find('tr').each((_, tr) => {
      const tds = $(tr).find('td');
      if (tds.length < 5) return;
      // col 1 = Symbol, col 4 = %Change, col 6 = Turnover RSD
      const symbol = $(tds[1]).text().trim().toUpperCase();
      if (!symbol || seen.has(symbol)) return;
      seen.add(symbol);

      const pct = parsePercent($(tds[4]).text());
      const turnoverVal = tds.length > 6 ? parseDecimal($(tds[6]).text()) : null;

      if (pct !== null && pct > 0) gainers.push({ symbol, change_pct: pct });
      if (pct !== null && pct < 0) losers.push({ symbol, change_pct: pct });
      if (turnoverVal !== null && turnoverVal > 0) {
        mostTraded.push({ symbol, turnover: turnoverVal });
        totalTurnover += turnoverVal;
      }
    });
  });

  gainers.sort((a, b) => b.change_pct - a.change_pct);
  losers.sort((a, b) => a.change_pct - b.change_pct);
  mostTraded.sort((a, b) => b.turnover - a.turnover);

  return {
    ts: toBelgradeIsoString(new Date()),
    total_turnover: totalTurnover,
    gainers: gainers.slice(0, 10),
    losers: losers.slice(0, 10),
    most_traded: mostTraded.slice(0, 10),
  };
}
