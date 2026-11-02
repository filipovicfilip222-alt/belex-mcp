# Demo prompts

Three scripted conversations from the v0.1 definition-of-done. Each is meant
to be pasted into Claude Desktop with the `belex-mcp` server connected.

## 1. Currency check, with a comparison

> What was the official EUR middle rate yesterday, and how does it compare to a month ago?

Expected tool calls:
1. `nbs_get_exchange_rate({ currency: "EUR", date: "<yesterday>" })`
2. `nbs_get_exchange_rate({ currency: "EUR", date: "<a month before yesterday>" })`

Expected answer style:

> The official middle rate on **2026-05-11** was **117.25** RSD/EUR. A month earlier on
> **2026-04-11** it was **117.04**, so the dinar has weakened by roughly **0.18%**
> over the month.

## 2. Top gainers with sector context

> Show me the top three gainers on Belex today and what sector they're in.

Expected tool calls:
1. `belex_get_market_summary({})`
2. `belex_get_company_profile({ symbol })` for each of the top three

Expected answer style: a three-row table with `Symbol | Change % | Sector`.

## 3. Index composition

> What is BELEX15 made of?

Expected tool calls:
1. `belex_get_index_constituents({ name: "BELEX15" })`
2. Optionally `belex_get_company_profile({ symbol })` for the top one or two to
   give the user a friendly name + sector.

Expected answer style: a list of the 15 constituent tickers with company
names, ordered by published weight if available.

---

## Tips for getting good results

- Ask in either Serbian or English; the schemas are English but the
  conversational layer is the LLM's.
- For long ranges (e.g., 6 months of daily rates), expect the first call to
  be slow — the politeness budget caps us at 1 req/s per host. Subsequent
  calls hit the in-process cache.
- Errors come back as JSON with a `code` field. The LLM should be able to
  recover from `NOT_FOUND` (weekend / holiday / unknown symbol) without your
  intervention.
