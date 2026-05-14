/**
 * Time helpers. Everything user-facing in this codebase is `Europe/Belgrade`.
 *
 * We deliberately avoid pulling in a date library (date-fns, luxon, dayjs):
 * the operations we need are small, the `Intl.DateTimeFormat` API gives us
 * timezone-aware formatting natively, and avoiding a date dependency keeps
 * the install footprint minimal.
 */

import { ToolError } from './errors.js';

export const TZ = 'Europe/Belgrade';

/** ISO date (calendar day) regex: `YYYY-MM-DD`. */
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Strictly parse `YYYY-MM-DD`. Rejects partial or out-of-range dates.
 * Throws `INVALID_INPUT` on failure.
 */
export function parseIsoDate(value: string): { y: number; m: number; d: number } {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    throw new ToolError('INVALID_INPUT', `Expected ISO date "YYYY-MM-DD", got "${value}"`);
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  // Round-trip check: catches things like "2025-02-30".
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() + 1 !== m ||
    probe.getUTCDate() !== d
  ) {
    throw new ToolError('INVALID_INPUT', `Invalid calendar date "${value}"`);
  }
  return { y, m, d };
}

/**
 * Format a `Date` as ISO 8601 with offset for `Europe/Belgrade`.
 * Example: `2026-05-12T10:23:45+02:00`.
 */
export function toBelgradeIsoString(date: Date): string {
  // Belgrade DST rules: CET (+01:00) in winter, CEST (+02:00) in summer.
  // Use Intl to format the wall-clock time, then compute the offset.
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const wall = `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}`;

  const offset = belgradeOffsetMinutes(date);
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  const oh = String(Math.floor(abs / 60)).padStart(2, '0');
  const om = String(abs % 60).padStart(2, '0');
  return `${wall}${sign}${oh}:${om}`;
}

/** UTC offset of `Europe/Belgrade` at `date`, in minutes. +60 or +120. */
export function belgradeOffsetMinutes(date: Date): number {
  // Trick: format the same instant once as if in UTC and once as if in Belgrade,
  // diff the wall clocks. Works across DST without a tz library.
  const utcMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  );

  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const localMs = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour),
    Number(map.minute),
    Number(map.second),
  );
  return Math.round((localMs - utcMs) / 60000);
}

/** Today's calendar date in Belgrade, as `YYYY-MM-DD`. */
export function todayIsoBelgrade(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  // sv-SE gives `YYYY-MM-DD` directly.
  return parts;
}

/**
 * Enumerate every calendar date `YYYY-MM-DD` between `from` and `to`, inclusive.
 * Order is ascending. Both ends are validated via `parseIsoDate`.
 */
export function enumerateDates(from: string, to: string): string[] {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  const start = Date.UTC(a.y, a.m - 1, a.d);
  const end = Date.UTC(b.y, b.m - 1, b.d);
  if (start > end) {
    throw new ToolError('INVALID_INPUT', `"from" (${from}) is after "to" (${to})`);
  }
  const out: string[] = [];
  for (let t = start; t <= end; t += 86400_000) {
    const dt = new Date(t);
    out.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate(),
      ).padStart(2, '0')}`,
    );
  }
  return out;
}
