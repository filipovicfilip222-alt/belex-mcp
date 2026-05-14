# Fixtures

Saved upstream responses used by unit tests. Each fixture pairs with a parser
test under `tests/unit/`.

## Status of fixtures in this directory

The fixtures committed here are **synthetic** — they were hand-crafted to
match the parser's *documented* assumptions about the structure of Belex and
NBS pages. They prove that the parser correctly handles the shape it claims to
handle, but they do **not** confirm that the shape itself matches the live
site.

When Week 0 validation work begins (see `docs/data-sources.md`):

1. Replace each synthetic fixture with a real saved response from the live
   page (using `curl -A 'belex-mcp/dev' '<url>' -o fixtures/.../name.html`).
2. If the live shape differs from what the synthetic fixture assumed,
   update the parser to match, then re-run tests.
3. Commit fixture + parser change together so the test always exercises the
   real shape.

## Layout

```
fixtures/
├── belex/
│   ├── list_companies.html
│   ├── company_profile_aerodrom.html
│   ├── quote_aerodrom.html
│   ├── historical_aerodrom.html
│   ├── index_belex15.html
│   ├── index_constituents_belex15.html
│   └── market_summary.html
└── nbs/
    ├── rates_today.xml
    ├── rates_weekend_empty.xml
    ├── reference_rate.html
    └── inflation.html
```

## Conventions

- Save HTML/XML verbatim, do not pretty-print.
- Filename matches the parser function: `getQuote` → `quote_<symbol>.html`.
- One fixture per parser code path. Add a second fixture if a branch (e.g.,
  weekend-empty NBS XML) needs its own.
- Fixture files are NOT formatted by Prettier (see `.prettierignore`).
