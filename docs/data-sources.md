# Data sources

This document is the **Week 0 deliverable** referenced in
[`belex-mcp-project-docs.md` §4.1](../belex-mcp-project-docs.md). Per the project
rules, no tool code should be merged that depends on a source row whose
`Verified` column is still `no`.

Status legend:

- `verified` — URL fetched, response shape inspected, fixture saved under `fixtures/`
- `partial`  — URL fetched but parsing strategy is provisional
- `needs verification` — endpoint documented from public knowledge only; **must be
  re-checked against the live site before relying on it**

---

## Belex (Belgrade Stock Exchange)

| # | Source | URL pattern (candidate) | Format | Refresh | Auth | Rate limit | Status | Notes |
|---|---|---|---|---|---|---|---|---|
| B1 | Listed instruments | `https://www.belex.rs/eng/trgovanje/hartije` | HTML | EOD | none | TBD | needs verification | Source for `belex_list_companies`. Look for a `<table>` of symbols with ISIN / name / market column. |
| B2 | Company profile | `https://www.belex.rs/eng/trgovanje/hartija/<SYMBOL>` | HTML | as-changed | none | TBD | needs verification | Source for `belex_get_company_profile`. Confirm whether ISIN, sector, website, address all live on one page. |
| B3 | Single-instrument quote | `https://www.belex.rs/eng/trgovanje/hartija/<SYMBOL>` | HTML | intraday + EOD | none | TBD | needs verification | Source for `belex_get_quote`. Confirm field labels for last / open / high / low / volume / turnover. |
| B4 | Historical prices CSV | `https://www.belex.rs/...?action=hist_export&symbol=<S>&from=<d>&to=<d>` | CSV | EOD | none | TBD | needs verification | Prefer CSV export over scraping a paginated HTML table if it exists; otherwise fall back to HTML. |
| B5 | Index page | `https://www.belex.rs/eng/trgovanje/indeksi/belex15` (and `/belexline`) | HTML | intraday | none | TBD | needs verification | Source for `belex_get_index`. |
| B6 | Index constituents | `https://www.belex.rs/eng/trgovanje/indeksi/belex15/sastav` | HTML | as-changed | none | TBD | needs verification | Source for `belex_get_index_constituents`. Weights may not be published; if absent, return `weight_pct: undefined`. |
| B7 | Daily market summary | `https://www.belex.rs/eng/trgovanje/izvestaji/dnevni` | HTML | EOD | none | TBD | needs verification | Source for `belex_get_market_summary` (turnover, top gainers/losers/most-traded). |

### Belex investigation checklist

For each candidate above, when you sit down to verify:

1. `curl -A 'belex-mcp/dev' '<url>' -o fixtures/belex/<name>.html` — save the
   actual response.
2. Open in a browser side-by-side; check that `curl` and the browser see the
   same DOM (some Belex pages render server-side, some hydrate).
3. Update the parser in `src/clients/belexClient.ts` to match the real
   selectors. Replace every `// VERIFY:` comment touched.
4. Flip the row's `Status` to `verified` and commit the fixture in the same PR
   as the parser change.

---

## NBS (Narodna banka Srbije)

| # | Source | URL pattern (candidate) | Format | Refresh | Auth | Rate limit | Status | Notes |
|---|---|---|---|---|---|---|---|---|
| N1 | Currency list | `https://www.nbs.rs/kursnaListaModul/SrednjiKursLista.faces` | HTML | static-ish | none | low | needs verification | Source for `nbs_list_currencies`. May also be derived from a single rate XML. |
| N2 | Daily rate XML | `https://www.nbs.rs/kursnaListaModul/SrednjiKursnaLista.xml` | XML | daily 08:00 CET | none | low | needs verification | Source for `nbs_get_exchange_rate`. Verify exact URL — historical NBS exports have used `.faces`-served downloads. |
| N3 | Rate history | `https://www.nbs.rs/...?from=<d>&to=<d>&currency=<C>` | XML or CSV | daily | none | low | needs verification | Source for `nbs_get_exchange_rate_series`. May require day-by-day calls if no range endpoint exists. |
| N4 | Reference rate | `https://www.nbs.rs/internet/english/30/30_4/` | HTML | as-changed | none | low | needs verification | Source for `nbs_get_reference_rate`. Single percentage value on the page. |
| N5 | Inflation (CPI) | `https://www.nbs.rs/internet/english/scripts/showContent.html?id=14512` | HTML | monthly | none | low | needs verification | Source for `nbs_get_inflation`. Republic Statistical Office (RZS) is the authoritative source; NBS republishes. Watch for stale data. |
| N6 | SOAP rate service | `https://webservices.nbs.rs/...?wsdl` | SOAP | daily | account | n/a | out of scope (v0.1) | Documented in NBS site; requires registration. Not used in v0.1. |

### NBS investigation checklist

1. NBS exposes both Serbian and English-language pages; the English path
   (`/internet/english/...`) tends to be more stable for our use. Pin to English
   for v0.1.
2. The exchange-rate XML is the load-bearing source. If it has moved or the
   URL pattern changed, **stop and re-plan NBS before writing more parsers**.
3. Save one weekday's XML and one weekend's XML to `fixtures/nbs/` — NBS does
   not publish weekend rates, and our error path for that case is `NOT_FOUND`,
   not `UPSTREAM_DOWN`. We need both fixtures to test that branch.

---

## Politeness budget

Independent of which sources we end up using:

- One outbound request per second per host, max. Implemented in
  `src/lib/http.ts` as a per-host token bucket.
- `User-Agent: belex-mcp/<version> (+https://github.com/filipovicfilip222-alt/belex-mcp)`.
- Exponential backoff with full jitter on `5xx` / `429`.
- No concurrent fetches against the same path.
- Cache TTLs (see §4.2 of the project docs): quotes 60s, indices 60s,
  historical 24h, rates 6h, profiles 7d.

## Known unknowns / risks captured early

- **Belex CSV export availability**: not confirmed. If it does not exist, the
  historical-prices tool will scrape the paginated HTML table and may be
  significantly slower for long date ranges. Behavior is acceptable but the
  per-call cost is much higher; account for the cache TTL accordingly.
- **NBS endpoint stability**: NBS has moved URLs in the past. The `nbsClient`
  abstracts the URL set behind a small `endpoints` object so a URL move is a
  one-file change.
- **Inflation source**: NBS republishes RZS data with a lag. We will surface
  `period` exactly as published rather than `latest` always, so the LLM can
  tell the user when the data point is from.
