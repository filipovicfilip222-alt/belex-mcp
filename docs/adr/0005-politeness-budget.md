# 0005 — Per-host rate limiting and politeness budget

Date: 2026-05-12
Status: Accepted

## Context

`bgdx.rs` (the Belgrade Stock Exchange, formerly `belex.rs`) and `nbs.rs` are
not commercial data providers. They are public exchange and central-bank
websites without published rate limits or commercial APIs. We
have to assume that abusive client behavior gets us blocked, and that being
blocked breaks every user of this MCP server at once.

## Decision

The HTTP layer enforces, unconditionally:

1. **One outbound request per second per host.** A per-host token bucket in
   `src/lib/http.ts` gates every fetch. Bursts above 1 RPS wait, not error.
2. **No concurrent fetches to the same path.** A per-URL `Promise` deduper
   means that if two tool calls race for the same resource, one fetch fires
   and both calls receive the same response.
3. **Exponential backoff with full jitter on 5xx and 429.** Up to three retries
   with base 500 ms. After three failures, throw `UPSTREAM_DOWN` (or
   `RATE_LIMITED` for repeated 429s).
4. **Stable User-Agent.** Always
   `belex-mcp/<version> (+https://github.com/filipovicfilip222/belex-mcp)`.
   Sites that want to contact us can find us.
5. **Cache aggressively.** The TTLs in ADR 0002 are tuned so that a realistic
   conversation session can run dozens of tool calls and produce only a
   handful of upstream requests.

These rules are values in `src/lib/http.ts` and are not overridable per call.
A tool that thinks it needs to bypass them is a tool whose design needs
revisiting.

## Consequences

- Worst-case latency on a cold path is bounded: at most one fetch per second
  per host, no parallel hits, finite retries. A tool call cannot accidentally
  storm an upstream.
- The 1 RPS cap is observable in the client: a session that calls eight Belex
  tools in quick succession will see staggered latencies on the first call
  for each. Subsequent calls hit cache.
- We accept that we are slightly slower than the absolute minimum. That is
  the price of being a well-behaved client of sites that publish no API or
  rate limits.
