# 0002 — LRU-only cache, no Redis

Date: 2026-05-12
Status: Accepted

## Context

Two upstreams (Belex, NBS) publish slowly-changing data. We must not hammer
them: politeness rules cap us at one request per second per host, and the data
itself rarely changes faster than once a minute (quotes) or once a day (rates,
historical bars).

A naive design might reach for Redis to share cache state across processes.
For this project, that would be ceremony for no benefit: the MCP server is a
single long-lived stdio process per LLM client; there is no horizontal scale
story, no second consumer of the cache, and no requirement for cache survival
across restarts.

## Decision

The cache is one in-process `lru-cache` instance, keyed by `(tool, args)`.
TTLs per content type are:

| Content | TTL |
|---|---|
| Quotes | 60 s |
| Indices | 60 s |
| Historical bars | 24 h |
| Exchange rates | 6 h |
| Company profiles | 7 d |
| Currency list | 7 d |

No Redis. No SQLite. No disk persistence. The cache lives and dies with the
process.

## Consequences

- Zero infrastructure dependencies to run the server. `npx belex-mcp` is the
  whole story.
- A cold start always means a real fetch. That is acceptable because the
  server is long-lived: the first call after `claude desktop` launches is the
  only cold call most users will ever see.
- If we ever expose the same tools as an HTTP service with multiple replicas,
  cache hit rate will drop and we may need to revisit. That is a v0.4 problem
  at the earliest and would warrant a superseding ADR at that time.
