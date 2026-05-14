/**
 * Zod schemas for Belex tool inputs and outputs.
 *
 * Inputs are referenced when registering tools with the MCP SDK; the SDK
 * derives JSON Schema for the LLM. Outputs are applied via `.parse()` at the
 * client boundary so a parser regression fails fast with a clear error rather
 * than handing malformed data to the LLM.
 */

import { z } from 'zod';

// ---------- Inputs ----------

export const BelexMarketSchema = z.enum(['regulated', 'mtp']);
export type BelexMarket = z.infer<typeof BelexMarketSchema>;

export const ListCompaniesInput = z.object({
  market: BelexMarketSchema.optional(),
});

export const SymbolInput = z.object({
  symbol: z
    .string()
    .min(1, 'symbol must not be empty')
    .max(20, 'symbol unreasonably long')
    .transform((s) => s.toUpperCase()),
});

export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const HistoricalPricesInput = z.object({
  symbol: SymbolInput.shape.symbol,
  from: IsoDate,
  to: IsoDate,
});

export const IndexNameSchema = z.enum(['BELEX15', 'BELEXLINE']);
export type IndexName = z.infer<typeof IndexNameSchema>;

export const IndexInput = z.object({
  name: IndexNameSchema,
});

// ---------- Outputs ----------

export const CompanyListItem = z.object({
  symbol: z.string(),
  name: z.string(),
  isin: z.string().nullable(),
  market: BelexMarketSchema,
});
export type CompanyListItem = z.infer<typeof CompanyListItem>;

export const CompanyProfile = z.object({
  symbol: z.string(),
  name: z.string(),
  isin: z.string().nullable(),
  sector: z.string().nullable(),
  website: z.string().nullable(),
  address: z.string().nullable(),
});
export type CompanyProfile = z.infer<typeof CompanyProfile>;

export const Quote = z.object({
  symbol: z.string(),
  last: z.number().nullable(),
  open: z.number().nullable(),
  high: z.number().nullable(),
  low: z.number().nullable(),
  volume: z.number().nullable(),
  turnover: z.number().nullable(),
  change_pct: z.number().nullable(),
  ts: z.string(),
});
export type Quote = z.infer<typeof Quote>;

export const HistoricalBar = z.object({
  date: z.string(),
  open: z.number().nullable(),
  high: z.number().nullable(),
  low: z.number().nullable(),
  close: z.number().nullable(),
  volume: z.number().nullable(),
});
export type HistoricalBar = z.infer<typeof HistoricalBar>;

export const IndexSnapshot = z.object({
  name: IndexNameSchema,
  value: z.number(),
  change_pct: z.number().nullable(),
  ts: z.string(),
});
export type IndexSnapshot = z.infer<typeof IndexSnapshot>;

export const IndexConstituent = z.object({
  symbol: z.string(),
  weight_pct: z.number().optional(),
});
export type IndexConstituent = z.infer<typeof IndexConstituent>;

export const MarketMover = z.object({
  symbol: z.string(),
  change_pct: z.number(),
});

export const MostTraded = z.object({
  symbol: z.string(),
  turnover: z.number(),
});

export const MarketSummary = z.object({
  ts: z.string(),
  total_turnover: z.number(),
  gainers: z.array(MarketMover),
  losers: z.array(MarketMover),
  most_traded: z.array(MostTraded),
});
export type MarketSummary = z.infer<typeof MarketSummary>;
