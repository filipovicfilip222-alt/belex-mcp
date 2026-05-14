# 0001 — No frameworks; the MCP SDK is the framework

Date: 2026-05-12
Status: Accepted

## Context

`belex-mcp` is a long-lived stdio process. The natural temptation is to reach
for Express, Nest, or fastify out of habit. Doing so would add a non-trivial
dependency surface, a routing layer we will never use (the MCP SDK already
dispatches by tool name), and a vector for upgrade churn over the project's
expected lifetime.

The Model Context Protocol SDK already provides:

- JSON-RPC dispatch over stdio
- A tool registration API
- Automatic JSON Schema derivation from Zod schemas

There is nothing left for a web framework to do.

## Decision

The MCP SDK is the only "framework" in the runtime path. No Express, Nest,
fastify, Hono, Koa, or other HTTP server framework will be added — not for
features, not for tests, not for transport.

Per the project documentation:

> No frameworks. No Nest. No Express. The server reads stdio and answers.

If a future v0.x feature requires HTTP (e.g., exposing the same tools over
HTTP/SSE in addition to stdio), the MCP SDK's HTTP transport will be used
directly. No application-level framework is introduced even then.

## Consequences

- The runtime dependency surface stays minimal:
  `@modelcontextprotocol/sdk`, `zod`, `undici`, `cheerio`, `fast-xml-parser`,
  `lru-cache`. That is the entire production tree.
- Patching for security takes minutes, not hours.
- Newcomers can read `src/index.ts` end-to-end in under a minute.
- We give up the conveniences of a framework. We do not need them.
