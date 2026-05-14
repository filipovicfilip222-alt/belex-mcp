# 0004 — Structured error codes over generic Error

Date: 2026-05-12
Status: Accepted

## Context

When a tool call fails, the LLM needs to know *why* in a form it can act on:
"the symbol doesn't exist" is a different recovery story from "the upstream
is down" or "you sent the wrong shape." Stack traces are useless to an LLM
client; the client needs a stable code and a short, plain-English message.

## Decision

All thrown errors that cross a tool boundary are instances of `ToolError`
(`src/lib/errors.ts`) carrying one of five `code` values:

| Code | When |
|---|---|
| `INVALID_INPUT` | The caller's arguments are malformed (Zod parse failure). |
| `NOT_FOUND` | The upstream successfully said "no such record" (404, empty page). |
| `UPSTREAM_DOWN` | The upstream returned 5xx, timed out, or sent unparseable output. |
| `RATE_LIMITED` | We were 429'd, or our local token bucket rejected the call. |
| `STALE_CACHE` | We served a stale cached value because the upstream is down and the cached value is past TTL. |

The MCP SDK converts thrown errors into tool-level error responses (not
transport errors), so the LLM sees the code in the result and can recover.

## Consequences

- Every error path inside the codebase has exactly one structured class.
  `try { ... } catch (e) { throw new ToolError(...) }` at the boundary is the
  pattern.
- Logs include the original cause via `ToolError.cause`. The client only sees
  the code and a short message; the cause stays server-side.
- Adding a new code is an explicit change to `errors.ts` and the table above.
  This is a feature: it forces conversation about whether a sixth code is
  really earning its keep.
