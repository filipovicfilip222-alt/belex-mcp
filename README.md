# belex-mcp

> MCP server for **Belgrade Stock Exchange (Belex)** and **National Bank of
> Serbia (NBS)** data. To my knowledge, the first open-source
> [MCP](https://modelcontextprotocol.io) server for the Serbian financial
> market.

[![npm](https://img.shields.io/npm/v/belex-mcp.svg)](https://www.npmjs.com/package/belex-mcp)
[![CI](https://github.com/filipovicfilip222/belex-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/filipovicfilip222/belex-mcp/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## What is this?

`belex-mcp` is a Node.js / TypeScript MCP server that exposes Belex quotes,
indices, NBS exchange rates and the NBS key policy rate as standardized tools
that LLM clients (Claude Desktop, Cursor, custom agents) can call. Until now,
asking an LLM about Serbian markets meant shipping custom scraping inside the
agent or pretending the data didn't exist. This collapses that into one
`npx belex-mcp`.

## Quick start (Claude Desktop)

1. Make sure you have Node.js 20 or newer.
2. Open your Claude Desktop config file:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
3. Add `belex-mcp` to the `mcpServers` section:

```json
{
  "mcpServers": {
    "belex": {
      "command": "npx",
      "args": ["-y", "belex-mcp"]
    }
  }
}
```

4. Restart Claude Desktop. Ask: _"What was the official EUR/RSD middle rate
   yesterday?"_.
   See [`examples/demo-prompts.md`](examples/demo-prompts.md) for more.

## Tools

All tools return JSON. Timestamps are ISO 8601 in `Europe/Belgrade`. Prices are
RSD unless noted.

| Tool | Purpose |
|---|---|
| `belex_list_companies` | Instruments listed on Belex |
| `belex_get_company_profile` | Profile for a single symbol |
| `belex_get_quote` | Latest quote (last, OHLCV, change %) |
| `belex_get_historical_prices` | Daily OHLCV bars for roughly the last 20 trading days |
| `belex_get_index` | BELEX15 / BELEXLINE current value |
| `belex_get_index_constituents` | Index members and weights |
| `belex_get_market_summary` | EOD turnover, gainers, losers, most-traded |
| `nbs_list_currencies` | Currencies NBS publishes |
| `nbs_get_exchange_rate` | Official middle rate for a date |
| `nbs_get_exchange_rate_series` | Daily official middle rates across a range |
| `nbs_get_reference_rate` | NBS key policy rate |

Full tool reference: [`docs/tools.md`](docs/tools.md).

## Known limitations

- `nbs_get_inflation` is temporarily removed. After the NBS website redesign
  there is no stable public source for CPI data, so the tool is not
  registered. It will come back once it returns real data.
- `nbs_get_exchange_rate` returns only the official middle rate (`mid`). The
  `buy` and `sell` fields are always `null`.
- `belex_get_historical_prices` only covers roughly the last 20 trading days.
  The source page ignores date parameters, so the bars are filtered to
  `[from, to]` locally and older ranges return an empty array.

## Examples

Three demo conversations that exercise multiple tools live in
[`examples/demo-prompts.md`](examples/demo-prompts.md).

## Data sources and terms

The data belongs to the Belgrade Stock Exchange (BELEX) and the National Bank
of Serbia (NBS). `belex-mcp` is not affiliated with either of them.

- **Where the data comes from.** The server runs locally over stdio. When a
  tool is called, your machine fetches the public pages of `bgdx.rs` and
  `nbs.rs` and keeps the result in an in-process cache (LRU). This project
  does not host, store or republish the data. The exact pages are listed in
  [`docs/data-sources.md`](docs/data-sources.md).
- **Terms of use.** Each source's own terms apply to its data:
  - BELEX: [Disclaimer](https://bgdx.rs/eng/o_berzi/disclaimer) and
    [Data Feed](https://bgdx.rs/eng/proizvodi_i_usluge/datafeed)
  - NBS: [Copyright](https://nbs.rs/en/copyright/index.html)

  You are responsible for using the data in line with these terms, especially
  before you store, republish or commercially use it.
- **Accuracy.** Prices and rates are for information only. For trading or
  settlement, use the official source directly.
- **Tests.** The fixtures in this repository are hand-written with invented
  values; they are not copies of BELEX or NBS pages.

The HTTP layer enforces a politeness budget of one request per second per
host, exponential backoff with jitter, and a stable `User-Agent`.

## Architecture

```
LLM client (Claude Desktop / Cursor)
        │  MCP JSON-RPC over stdio
        ▼
belex-mcp server
  ├── MCP SDK runtime
  ├── Tool registry + Zod input schemas
  ├── belexClient   ──► bgdx.rs (HTML)
  └── nbsClient     ──► nbs.rs (HTML)
        ▼
HTTP layer (undici, retry+backoff, LRU cache, rate limiter)
```

Decisions and trade-offs are recorded as ADRs under
[`docs/adr/`](docs/adr/).

## Development

```bash
git clone https://github.com/filipovicfilip222/belex-mcp.git
cd belex-mcp
npm install
npm run typecheck   # strict TS check
npm run lint        # ESLint flat config
npm test            # vitest unit tests
npm run test:integration   # opt-in; hits live sources
```

Design notes, tool reference and ADRs live under [`docs/`](docs/). Every tool has a Zod
input schema, a fixture-backed unit test, and a wrapper in
`src/clients/`. See [`fixtures/README.md`](fixtures/README.md) for fixture
conventions.

## Contributing

Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`) only. One
logical change per commit. Open an issue before any change touching more than
three files.

## License

MIT. See [LICENSE](LICENSE).
