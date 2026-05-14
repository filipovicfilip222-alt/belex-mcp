# 0003 — Zod for input validation and schema derivation

Date: 2026-05-12
Status: Accepted

## Context

The MCP protocol asks each tool to declare an input schema as JSON Schema. The
LLM consumes that schema to generate well-formed calls. We also want runtime
validation of inputs so a malformed tool call fails with a clear `INVALID_INPUT`
error rather than a cryptic crash inside a parser.

We need: one source of truth for the shape of each tool's input, that both
generates JSON Schema for the LLM and validates at runtime in TypeScript.

## Decision

Use `zod` for every tool input and every parsed upstream output. The MCP SDK
accepts Zod schemas directly when registering tools; it converts them to JSON
Schema for the protocol layer.

Output schemas (`src/schemas/belex.ts`, `src/schemas/nbs.ts`) also use Zod.
That gives us a free "parsed-shape-asserter" we apply at the end of each
client method, so a parser regression triggers an `UPSTREAM_DOWN` error
immediately at the boundary instead of leaking malformed data to the LLM.

## Consequences

- One library, three jobs (input validation, schema declaration, output
  validation).
- We pay the runtime cost of parsing both directions on every call. For our
  payload sizes (a few KB per call at most), this is negligible.
- Generated JSON Schema is automatic and never drifts from the runtime
  validator.
- Tests can use `schema.parse(fixture)` as a one-line assertion that the
  parser produced the right shape.
