# Architecture Decision Records

This directory captures the small number of decisions that are load-bearing
for `belex-mcp`. Each record is short, dated, and labelled `Accepted`,
`Superseded`, or `Rejected`.

Format follows Michael Nygard's original ADR template:

1. **Title** — `NNNN-short-title.md`
2. **Status**
3. **Context**
4. **Decision**
5. **Consequences**

Index:

- [0001 — No frameworks; the MCP SDK is the framework](0001-no-frameworks.md)
- [0002 — LRU-only cache, no Redis](0002-lru-only-cache.md)
- [0003 — Zod for validation and JSON Schema derivation](0003-zod-for-validation.md)
- [0004 — Structured error codes over generic Error](0004-structured-errors.md)
- [0005 — Per-host rate limiting and politeness budget](0005-politeness-budget.md)
