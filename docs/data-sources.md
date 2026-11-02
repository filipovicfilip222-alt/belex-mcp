# Data sources

Every upstream page `belex-mcp` reads, as implemented in
`src/clients/belexClient.ts` and `src/clients/nbsClient.ts`. URL patterns and
selectors were checked against the live pages on 2026-05-14.

All requests are made from the user's machine when a tool is called. Nothing
is hosted or stored outside the in-process cache. Use of the data is subject
to each source's terms; see [Data sources and terms](../README.md#data-sources-and-terms)
in the README.

---

## Belex (Belgrade Stock Exchange): `https://bgdx.rs`

The exchange's site moved from `belex.rs` to `bgdx.rs`; the client only uses
`bgdx.rs`. All pages are server-rendered HTML in English (`/eng/...`) and
need no authentication. Table numbers below are 0-based, as in the code.

| # | Page | URL | Used by | Status | Notes |
|---|---|---|---|---|---|
| B1 | Prime Listing shares | `/eng/trgovanje/dnevni/prime/akcije` | `belex_list_companies` (`regulated`) | verified 2026-05-14 | First `<table>`; symbol is the link text, company name is the link's `title`. No ISIN on this page. |
| B2 | Open Market shares | `/eng/trgovanje/dnevni/open/akcije` | `belex_list_companies` (`regulated`) | verified 2026-05-14 | Same layout as B1. |
| B3 | MTP shares | `/eng/trgovanje/dnevni/mtp/akcije` | `belex_list_companies` (`mtp`) | verified 2026-05-14 | Same layout as B1. |
| B4 | Instrument daily page | `/eng/trgovanje/hartija/dnevni/<SYMBOL>` | `belex_get_company_profile`, `belex_get_quote` | verified 2026-05-14 | Table 1 is "Basic data" (name, ISIN, sector, web site); table 2 is "Daily data" (price, change, volume, turnover, open, high, low). An empty body or 404 maps to `NOT_FOUND`. |
| B5 | Instrument history | `/eng/trgovanje/istorijski/<SYMBOL>` | `belex_get_historical_prices` | verified 2026-05-14 | Table 1, one row per trading day. The page ignores date parameters and always serves roughly the last 20 trading days; the client filters to `[from, to]`. |
| B6 | Index daily page | `/eng/trgovanje/indeksi/belex15/dnevni`, `/eng/trgovanje/indeksi/belexline/dnevni` | `belex_get_index` | verified 2026-05-14 | Table 2 is "Daily data" (value, % change). |
| B7 | Index basket | `/eng/trgovanje/indeksi/belex15/korpa`, `/eng/trgovanje/indeksi/belexline/korpa` | `belex_get_index_constituents` | verified 2026-05-14 for BELEX15 | Table 0: issuer, symbol, quantity, free-float coefficient, weight. BELEXLINE uses the same URL pattern. |
| B8 | Market activity (gainers) | `/eng/trgovanje/aktivnost/rast` | `belex_get_market_summary` | verified 2026-05-14 | Several tables with issuer, symbol, price, % change, volume, turnover. Rows are de-duplicated by symbol. `total_turnover` is the sum of the turnover column of the rows on this page. |

## NBS (National Bank of Serbia)

| # | Page | URL | Used by | Status | Notes |
|---|---|---|---|---|---|
| N1 | Current official middle rate list | `https://webappcenter.nbs.rs/ExchangeRateWebApp/ExchangeRate/CurrentMiddleRate` (GET) | `nbs_list_currencies`, `nbs_get_exchange_rate` without `date` | verified 2026-05-14 | HTML table: currency code, numeric code, country, unit ("ВАЖИ ЗА"), middle rate. `mid` = middle rate / unit (e.g. HUF is quoted per 100). Only the middle rate is published here, so `buy`/`sell` are `null`. |
| N2 | Official middle rate list by date | `https://webappcenter.nbs.rs/ExchangeRateWebApp/ExchangeRate/IndexByDate` (POST, form body `Date=M/D/YYYY&ExchangeRateListTypeID=3`) | `nbs_get_exchange_rate` with `date`, `nbs_get_exchange_rate_series` | verified 2026-05-14 | Same table as N1. An empty body or 404 (weekends, holidays) maps to `NOT_FOUND`. The series tool makes one request per calendar day in the range. |
| N3 | Interest rates page | `https://www.nbs.rs/sr_RS/ciljevi-i-funkcije/monetarna-politika/kamatne-stope/` | `nbs_get_reference_rate` | verified 2026-05-14 | Row labelled "Референтна каматна стопа". The client reads the current rate; the tool's `date` input is currently ignored. |

### Not used

| Source | Why |
|---|---|
| `https://www.nbs.rs/kursnaListaModul/SrednjiKursnaLista.xml` | Decommissioned by NBS; replaced by N1/N2. |
| NBS CPI / inflation page | No stable public source after the NBS site redesign. `nbs_get_inflation` is not registered (see README, Known limitations). |
| NBS web service (`webservices.nbs.rs`) | Official SOAP service for exchange rates; requires registration. Not used. |

---

## When a page changes

1. Run `npm run test:integration` (hits the live pages listed above).
2. Compare the live page with the parser in `src/clients/` and update the
   selectors.
3. Update the matching synthetic fixture under `fixtures/` so it mirrors the
   new table structure, with invented names and values. Do not commit saved
   copies of upstream pages; see [`fixtures/README.md`](../fixtures/README.md).
4. Update the row above and its status date.

## Politeness budget

See [ADR 0005](adr/0005-politeness-budget.md). In short:

- One outbound request per second per host, enforced in `src/lib/http.ts`.
- `User-Agent: belex-mcp/<version> (+https://github.com/filipovicfilip222/belex-mcp)`.
- Exponential backoff with full jitter on `5xx` / `429`, up to three retries.
- Identical in-flight GET requests are collapsed into one fetch.
- Cache TTLs (`src/lib/cache.ts`): quotes 60 s, indices and market summary
  60 s, historical bars 24 h, exchange and reference rates 6 h, company
  profiles, company and currency lists and index baskets 7 days.

## Known risks

- **Page structure changes.** Every tool depends on HTML table layout. The
  integration tests are the early warning.
- **URL moves.** Both sources have moved URLs before (`belex.rs` → `bgdx.rs`,
  NBS XML → web app). Each client keeps its URLs in one `endpoints` object, so
  a move is a one-file change.
