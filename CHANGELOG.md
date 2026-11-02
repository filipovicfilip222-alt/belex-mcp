# Changelog

All notable changes to `belex-mcp` are documented here.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
and the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

### Removed
- `nbs_get_inflation` is no longer registered: it always failed with
  `UPSTREAM_DOWN`. It will be registered again once it has a working CPI
  source. The server now exposes 11 tools.
- Saved copies of `bgdx.rs` pages (`fixtures/belex/*_live.html`, 18 files) and
  six unused fixtures.

### Changed
- Unit-test fixtures are hand-written table skeletons with invented issuers,
  tickers and values; test expectations updated to match.
- Tool descriptions: the NBS rate tools now say "official middle rate", and
  `nbs_get_exchange_rate` states that `buy` and `sell` are always `null`.
  `belex_get_historical_prices` states that it covers roughly the last 20
  trading days and that older ranges return an empty array.

### Added
- README: "Known limitations" and "Data sources and terms" sections.
- `docs/tools.md`: "Known limitations" section.

### Fixed
- README: the "first open-source MCP server" claim is now hedged ("To my
  knowledge, ...").
- README, ADR 0005 and `docs/data-sources.md` still named the old `belex.rs`
  domain; they now use `bgdx.rs`. `docs/data-sources.md` is rewritten from the
  endpoints the clients actually call.
- README: broken link to a project document that is not in the repository,
  and a leftover CI test comment.

## [0.1.0] — 2026-05-14

First public release. All selectors validated against live pages.

### Added
- Initial repository scaffold: TypeScript 5 strict, Node ≥ 20, ES modules.
- MCP server over stdio using `@modelcontextprotocol/sdk`.
- Core libraries: `http` (undici, rate-limiting, retry), `cache` (LRU), `errors`, `time` (Europe/Belgrade).
- Zod schemas for all Belex and NBS tool outputs.
- Seven Belex tools: `belex_list_companies`, `belex_get_company_profile`,
  `belex_get_quote`, `belex_get_historical_prices`, `belex_get_index`,
  `belex_get_index_constituents`, `belex_get_market_summary`.
- Five NBS tools: `nbs_list_currencies`, `nbs_get_exchange_rate`,
  `nbs_get_exchange_rate_series`, `nbs_get_reference_rate`, `nbs_get_inflation`.
- Unit tests (71) with HTML fixtures under `fixtures/`; integration tests gated behind `RUN_INTEGRATION=1`.
- GitHub Actions CI on Node 20 and 22.
- `examples/claude-desktop-config.json` and `examples/demo-prompts.md`.

### Fixed
- Updated base URL `belex.rs` → `bgdx.rs` (Belex rebranded; old domain 301-redirects,
  undici does not follow redirects by default).
- Replaced all Belex endpoint URLs with the correct static-content paths validated
  against live `bgdx.rs` pages (several old paths returned AJAX shell HTML).
- Rewrote all Belex HTML parsers to match actual live page table structure:
  listing pages (symbol link / title attr), company detail (table eq(1)/eq(2)),
  historical prices (14-column format with arrow-img offset), index daily data
  (`<td class='lb'>` label cells), index constituents (korpa page format),
  market summary (aktivnost/rast multi-table with Issuer+Symbol+%Change+Turnover cols).
- Migrated NBS exchange rate from decommissioned XML endpoint to HTML scraping at
  `webappcenter.nbs.rs/ExchangeRateWebApp/ExchangeRate/CurrentMiddleRate`.
  Middle rate divided by unit multiplier (ВАЖИ ЗА) for currencies like HUF (×100).
  Only mid rate is published; `buy` and `sell` are now `null`.
- Updated NBS reference rate URL to `/sr_RS/ciljevi-i-funkcije/monetarna-politika/kamatne-stope/`.
- Fixed `parsePercent` to handle `"0,37% 5 RSD"` change-cell format (split on `%`, take first part).
- Removed `fast-xml-parser` dependency (NBS XML endpoint decommissioned; no longer needed).

### Known Limitations
- `nbs_get_inflation`: NBS CPI endpoint inaccessible after site redesign; tool throws
  `UPSTREAM_DOWN` with an informative message. Planned fix in v0.2.
- `belex_get_historical_prices`: Date-range query params (`?from=…&to=…`) are ignored by
  the server; the client fetches the last ~20 trading days and filters in memory.
  Ranges older than ~20 trading days return an empty array.

## [0.0.1] — scaffold

Pre-release placeholder; not published to NPM.
