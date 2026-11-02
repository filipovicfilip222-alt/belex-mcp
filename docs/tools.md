# Tool reference

Every tool returns JSON. All timestamps are ISO 8601 in `Europe/Belgrade`
unless explicitly noted. All monetary amounts are in **RSD** (Serbian dinar)
unless the field name says otherwise.

Every tool can throw one of five structured errors. See
[ADR 0004](adr/0004-structured-errors.md) for the full taxonomy.

---

## Belex tools

### `belex_list_companies`

List instruments listed on the Belgrade Stock Exchange.

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `market` | `"regulated" \| "mtp"` | no | Filter to one of Belex's two segments. Omit for all. |

**Output** — `Array<{ symbol, name, isin, market }>`

**Error codes** — `UPSTREAM_DOWN`, `RATE_LIMITED`

---

### `belex_get_company_profile`

Fetch a company profile by ticker symbol.

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `symbol` | `string` | yes | Belex ticker, case-insensitive. |

**Output** — `{ symbol, name, isin, sector, website, address }`

**Error codes** — `NOT_FOUND`, `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `belex_get_quote`

Latest quote for a symbol.

**Input**

| Field | Type | Required |
|---|---|---|
| `symbol` | `string` | yes |

**Output**

| Field | Type | Notes |
|---|---|---|
| `symbol` | `string` | echoed input |
| `last` | `number \| null` | last traded price (RSD) |
| `open` | `number \| null` | session open |
| `high` | `number \| null` | session high |
| `low` | `number \| null` | session low |
| `volume` | `number \| null` | shares traded |
| `turnover` | `number \| null` | RSD |
| `change_pct` | `number \| null` | percent change vs previous close |
| `ts` | `string` | ISO 8601, `Europe/Belgrade` |

**Error codes** — `NOT_FOUND`, `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `belex_get_historical_prices`

Daily OHLCV bars for a symbol for roughly the last 20 trading days, filtered
to `[from, to]`. Older ranges return an empty array.

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `symbol` | `string` | yes | |
| `from` | `string` | yes | ISO date `YYYY-MM-DD` |
| `to` | `string` | yes | ISO date, inclusive |

**Output** — `Array<{ date, open, high, low, close, volume }>`, sorted ascending.

**Error codes** — `NOT_FOUND`, `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `belex_get_index`

Current value of a Belex index.

**Input**

| Field | Type | Required |
|---|---|---|
| `name` | `"BELEX15" \| "BELEXLINE"` | yes |

**Output** — `{ name, value, change_pct, ts }`

**Error codes** — `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `belex_get_index_constituents`

Constituent instruments of a Belex index.

**Input**

| Field | Type | Required |
|---|---|---|
| `name` | `"BELEX15" \| "BELEXLINE"` | yes |

**Output** — `Array<{ symbol, weight_pct? }>`

`weight_pct` is omitted when the upstream does not publish weights.

**Error codes** — `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `belex_get_market_summary`

End-of-day market summary.

**Input** — none.

**Output**

| Field | Type | Notes |
|---|---|---|
| `ts` | `string` | ISO 8601 |
| `total_turnover` | `number` | RSD |
| `gainers` | `Array<{symbol, change_pct}>` | top movers up |
| `losers` | `Array<{symbol, change_pct}>` | top movers down |
| `most_traded` | `Array<{symbol, turnover}>` | by RSD turnover |

**Error codes** — `UPSTREAM_DOWN`

---

## NBS tools

### `nbs_list_currencies`

Currencies for which NBS publishes a daily official middle rate.

**Input** — none.

**Output** — `Array<{ code, name_sr, name_en }>` (`code` is ISO 4217).

**Error codes** — `UPSTREAM_DOWN`

---

### `nbs_get_exchange_rate`

Official NBS middle rate against RSD on a given date, per 1 unit of the
currency.

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `currency` | `string` | yes | ISO 4217, e.g. `EUR`, `USD`. |
| `date` | `string` | no | ISO date. Defaults to the most recent published rate. |

**Output**

| Field | Type | Notes |
|---|---|---|
| `currency` | `string` | echoed |
| `date` | `string` | ISO date, the date the rate is valid for |
| `buy` | `null` | always `null`: only the official middle rate is available |
| `mid` | `number \| null` | official middle rate |
| `sell` | `null` | always `null`: only the official middle rate is available |
| `source` | `"NBS"` | literal |

NBS does not publish rates on weekends and Serbian public holidays. Calling
this tool with such a date returns `NOT_FOUND`.

**Error codes** — `NOT_FOUND`, `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `nbs_get_exchange_rate_series`

A time series of official middle rates for one currency.

**Input**

| Field | Type | Required |
|---|---|---|
| `currency` | `string` | yes |
| `from` | `string` | yes |
| `to` | `string` | yes |

**Output** — `Array<{ date, mid }>`, ascending. Non-publication dates are
skipped, not filled.

**Error codes** — `NOT_FOUND`, `UPSTREAM_DOWN`, `INVALID_INPUT`

---

### `nbs_get_reference_rate`

NBS reference (key policy) rate.

**Input**

| Field | Type | Required | Notes |
|---|---|---|---|
| `date` | `string` | no | ISO date. Defaults to current rate. |

**Output** — `{ date, rate_pct }` where `rate_pct` is the annual rate, e.g.
`5.75`.

**Error codes** — `UPSTREAM_DOWN`, `INVALID_INPUT`

---

## Known limitations

- **`nbs_get_inflation` is temporarily removed.** The server does not
  register it: after the NBS website redesign there is no stable public
  source for CPI data. The client stub stays in `src/clients/nbsClient.ts`;
  the tool will be registered again once it returns real data.
- **`nbs_get_exchange_rate` returns only the official middle rate.** `buy`
  and `sell` are always `null`; the fields stay in the output for
  compatibility.
- **`belex_get_historical_prices` covers roughly the last 20 trading days.**
  The Belex history page ignores date parameters and always serves the most
  recent ~20 sessions. The client filters those to `[from, to]`; a range
  older than that returns an empty array, not an error.
