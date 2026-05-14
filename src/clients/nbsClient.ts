/**
 * NBS (Narodna banka Srbije) client.
 *
 * Selectors and endpoints validated against live NBS pages on 2026-05-14.
 *
 * The old XML endpoint (kursnaListaModul/SrednjiKursnaLista.xml) was
 * decommissioned by NBS. Data is now scraped from the NBS WebApp at
 * https://webappcenter.nbs.rs/ExchangeRateWebApp/.
 *
 * DEFERRED (v0.2): nbs_get_inflation — no stable public endpoint found after
 * the NBS website redesign. The old showContent.html?id=14512 is unreachable.
 */

import * as cheerio from 'cheerio';
import { fetchText } from '../lib/http.js';
import { ToolError } from '../lib/errors.js';
import { todayIsoBelgrade } from '../lib/time.js';
import {
  type Currency,
  type ExchangeRate,
  type ExchangeRateSeriesPoint,
  type Inflation,
  type ReferenceRate,
} from '../schemas/nbs.js';

const NBS_WEBAPP = 'https://webappcenter.nbs.rs/ExchangeRateWebApp';
const NBS_MAIN = 'https://www.nbs.rs';

export const endpoints = {
  /** Official middle-rate list for today. */
  middleRateCurrent: `${NBS_WEBAPP}/ExchangeRate/CurrentMiddleRate`,
  /** POST endpoint: body = `Date=MM%2FDD%2FYYYY&ExchangeRateListTypeID=3` */
  middleRateByDate: `${NBS_WEBAPP}/ExchangeRate/IndexByDate`,
  /** NBS interest rates page — contains reference rate. */
  referenceRate: `${NBS_MAIN}/sr_RS/ciljevi-i-funkcije/monetarna-politika/kamatne-stope/`,
} as const;

// ---------- Helpers ----------

function parseSerbianDecimal(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/\./g, '').replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Parse date from page header text like "КУРСНА ЛИСТА … НА ДАН 14.5.2026. ГОДИНЕ" */
function parseDateFromText(text: string): string {
  const m =
    text.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/) ??
    text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return todayIsoBelgrade();
  if (m[0].includes('-')) return m[0].slice(0, 10);
  const d = m[1]!.padStart(2, '0');
  const mo = m[2]!.padStart(2, '0');
  const y = m[3]!;
  return `${y}-${mo}-${d}`;
}

interface MiddleRateRow {
  code: string;
  amount: number;
  mid: number;
  date: string;
}

/**
 * Parse the NBS CurrentMiddleRate HTML table.
 * Table columns: ОЗНАКА ВАЛУТЕ | ШИФРА ВАЛУТЕ | НАЗИВ ЗЕМЉЕ | ВАЖИ ЗА | СРЕДЊИ КУРС
 * "ВАЖИ ЗА" is the unit multiplier (1 for most, 100 for HUF/JPY etc).
 * Mid rate stored per 1 unit: mid = СРЕДЊИ КУРС / ВАЖИ ЗА.
 */
export function parseMiddleRateHtml(html: string): MiddleRateRow[] {
  const $ = cheerio.load(html);
  const date = parseDateFromText($('body').text());

  const rows: MiddleRateRow[] = [];
  $('table').first().find('tr').each((_, tr) => {
    const tds = $(tr).find('td');
    if (tds.length < 5) return;
    const code = $(tds[0]).text().trim().toUpperCase();
    if (!code || code.length > 5) return;
    const amount = parseSerbianDecimal($(tds[3]).text()) ?? 1;
    const rawMid = parseSerbianDecimal($(tds[4]).text());
    if (rawMid === null) return;
    rows.push({ code, amount, mid: rawMid / amount, date });
  });
  return rows;
}

// ---------- Methods ----------

/** List currencies for which NBS publishes an official middle rate. */
export async function listCurrencies(): Promise<Currency[]> {
  const html = await fetchText(endpoints.middleRateCurrent);
  const rows = parseMiddleRateHtml(html);
  return rows.map((r) => ({
    code: r.code,
    name_sr: r.code,
    name_en: r.code,
  }));
}

/**
 * Official middle rate for `currency` on `date` (ISO YYYY-MM-DD; defaults to latest).
 * Only middle rate is available from this endpoint; buy/sell are set to null.
 */
export async function getExchangeRate(currency: string, date?: string): Promise<ExchangeRate> {
  let html: string;

  if (date) {
    // POST to IndexByDate — NBS expects M/D/YYYY format
    const [y, m, d] = date.split('-');
    const nbsDate = `${parseInt(m ?? '1')}/${parseInt(d ?? '1')}/${y}`;
    const body = new URLSearchParams({
      Date: nbsDate,
      ExchangeRateListTypeID: '3', // 3 = official middle rate
    });
    html = await fetchText(endpoints.middleRateByDate, {
      method: 'POST',
      body: body.toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      treat404AsEmpty: true,
    });
  } else {
    html = await fetchText(endpoints.middleRateCurrent, { treat404AsEmpty: true });
  }

  if (!html.trim()) {
    throw new ToolError('NOT_FOUND', `No NBS rates for ${date ?? 'today'}`, {
      details: { currency, date: date ?? null },
    });
  }

  const rows = parseMiddleRateHtml(html);
  const row = rows.find((r) => r.code === currency.toUpperCase());
  if (!row) {
    throw new ToolError('NOT_FOUND', `NBS does not publish a rate for ${currency}`, {
      details: { currency, date: date ?? null },
    });
  }

  return {
    currency: row.code,
    date: row.date,
    buy: null,
    mid: row.mid,
    sell: null,
    source: 'NBS' as const,
  };
}

/** Daily mid-rate series for `currency` over [from, to]. */
export async function getExchangeRateSeries(
  currency: string,
  from: string,
  to: string,
): Promise<ExchangeRateSeriesPoint[]> {
  // Enumerate dates and fetch each — gaps (weekends/holidays) are silently dropped
  const out: ExchangeRateSeriesPoint[] = [];
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    try {
      const rate = await getExchangeRate(currency, iso);
      if (rate.mid !== null) {
        out.push({ date: iso, mid: rate.mid });
      }
    } catch (err) {
      if (err instanceof ToolError && err.code === 'NOT_FOUND') {
        continue;
      }
      throw err;
    }
  }
  return out;
}

/**
 * NBS reference (key policy) rate.
 * Scraped from the NBS monetary-policy interest-rates page.
 * Table row: "Референтна каматна стопа | 5,75%"
 * Date is the date the rate was last set (not today), taken from page context.
 */
export async function getReferenceRate(_date?: string): Promise<ReferenceRate> {
  const html = await fetchText(endpoints.referenceRate);
  const $ = cheerio.load(html);

  let ratePct: number | null = null;

  $('table').each((_, table) => {
    $(table).find('tr').each((_, tr) => {
      const cells = $(tr).find('th, td');
      if (cells.length < 2) return;
      const label = $(cells[0]).text().trim().toLowerCase();
      const value = $(cells[1]).text().trim();
      if (label.includes('референтна каматна') || label.includes('referentna')) {
        ratePct = parseSerbianDecimal(value.replace('%', '').split('(')[0]!.trim());
      }
    });
  });

  if (ratePct === null) {
    throw new ToolError('UPSTREAM_DOWN', 'Could not parse NBS reference rate', {});
  }

  // Date from page text (NBS shows the date the rate was last changed)
  const bodyText = $('body').text();
  const date = parseDateFromText(bodyText) || todayIsoBelgrade();

  return { date, rate_pct: ratePct };
}

/**
 * NBS inflation data.
 * @throws {ToolError} UPSTREAM_DOWN — deferred to v0.2. The NBS website
 * was redesigned and no stable public endpoint for CPI data was found.
 * Planned replacement: scrape NBS statistics once a stable URL is confirmed.
 */
export async function getInflation(_period: 'latest' | string = 'latest'): Promise<Inflation> {
  throw new ToolError(
    'UPSTREAM_DOWN',
    'nbs_get_inflation is temporarily unavailable: the NBS website was redesigned and the CPI endpoint moved. This tool will be restored in v0.2. For current inflation data, visit www.nbs.rs directly.',
    {},
  );
}
