/**
 * Zod schemas for NBS tool inputs and outputs.
 */

import { z } from 'zod';

// ---------- Inputs ----------

export const CurrencyCode = z
  .string()
  .regex(/^[A-Za-z]{3}$/, 'expected ISO 4217 currency code')
  .transform((s) => s.toUpperCase());

export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const ExchangeRateInput = z.object({
  currency: CurrencyCode,
  date: IsoDate.optional(),
});

export const ExchangeRateSeriesInput = z.object({
  currency: CurrencyCode,
  from: IsoDate,
  to: IsoDate,
});

export const ReferenceRateInput = z.object({
  date: IsoDate.optional(),
});

export const InflationPeriod = z.union([z.literal('latest'), IsoDate.transform((s) => s.slice(0, 7)), z.string().regex(/^\d{4}-\d{2}$/)]);
export const InflationInput = z.object({
  period: z.union([z.literal('latest'), z.string().regex(/^\d{4}-\d{2}$/)]).optional(),
});

// ---------- Outputs ----------

export const Currency = z.object({
  code: z.string(),
  name_sr: z.string(),
  name_en: z.string(),
});
export type Currency = z.infer<typeof Currency>;

export const ExchangeRate = z.object({
  currency: z.string(),
  date: z.string(),
  // The NBS source only publishes the official middle rate, so `buy` and
  // `sell` are always null. They stay in the shape for compatibility.
  buy: z.number().nullable(),
  mid: z.number().nullable(),
  sell: z.number().nullable(),
  source: z.literal('NBS'),
});
export type ExchangeRate = z.infer<typeof ExchangeRate>;

export const ExchangeRateSeriesPoint = z.object({
  date: z.string(),
  mid: z.number(),
});
export type ExchangeRateSeriesPoint = z.infer<typeof ExchangeRateSeriesPoint>;

export const ReferenceRate = z.object({
  date: z.string(),
  rate_pct: z.number(),
});
export type ReferenceRate = z.infer<typeof ReferenceRate>;

export const Inflation = z.object({
  period: z.string(),
  yoy_pct: z.number(),
  mom_pct: z.number(),
});
export type Inflation = z.infer<typeof Inflation>;
