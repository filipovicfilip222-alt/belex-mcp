# Fixtures

Hand-written HTML used by the unit tests in `tests/unit/`. Each file mirrors
only the table structure that a parser reads on a `bgdx.rs` or `nbs.rs` page
(structure checked against the live pages on 2026-05-14). All issuers,
tickers, ISINs, prices and rates in these files are invented.

## Rules

- **Do not commit saved copies of upstream pages.** The content of those pages
  belongs to the Belgrade Stock Exchange and the National Bank of Serbia, and
  their terms of use apply (see "Data sources and terms" in the
  [README](../README.md#data-sources-and-terms)).
- When a live page changes, update the matching fixture by hand so it mirrors
  the new structure, with invented names and values.
- Keep fixtures minimal: only the tables and labels the parser reads, plus
  decoy tables where the parser depends on table position.
- One fixture per parser code path.
- Fixture files are not formatted by Prettier (see `.prettierignore`).

## Layout

```
fixtures/
├── belex/
│   ├── prime_listing.html               belex_list_companies (Prime Listing)
│   ├── open_market.html                 belex_list_companies (Open Market)
│   ├── mtp_listing.html                 belex_list_companies (MTP)
│   ├── company_detail_exmp.html         belex_get_company_profile, belex_get_quote
│   ├── historical_exmp.html             belex_get_historical_prices
│   ├── index_belex15.html               belex_get_index
│   ├── index_constituents_belex15.html  belex_get_index_constituents
│   └── market_summary.html              belex_get_market_summary
└── nbs/
    ├── rates_middle_rate.html           nbs_list_currencies, nbs_get_exchange_rate
    └── reference_rate.html              nbs_get_reference_rate
```
