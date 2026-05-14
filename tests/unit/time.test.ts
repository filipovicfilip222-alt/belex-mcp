import { describe, expect, it } from 'vitest';
import {
  TZ,
  parseIsoDate,
  toBelgradeIsoString,
  belgradeOffsetMinutes,
  todayIsoBelgrade,
  enumerateDates,
} from '../../src/lib/time.js';

describe('time helpers', () => {
  it('TZ constant is Europe/Belgrade', () => {
    expect(TZ).toBe('Europe/Belgrade');
  });

  describe('parseIsoDate', () => {
    it('parses a valid ISO date', () => {
      expect(parseIsoDate('2026-05-12')).toEqual({ y: 2026, m: 5, d: 12 });
    });

    it('rejects malformed strings', () => {
      expect(() => parseIsoDate('2026-5-12')).toThrow(/expected ISO date/i);
      expect(() => parseIsoDate('not a date')).toThrow();
      expect(() => parseIsoDate('')).toThrow();
    });

    it('rejects out-of-range calendar dates', () => {
      expect(() => parseIsoDate('2025-02-30')).toThrow(/Invalid calendar date/);
      expect(() => parseIsoDate('2025-13-01')).toThrow();
    });
  });

  describe('toBelgradeIsoString', () => {
    it('formats with +01:00 in winter', () => {
      // 2026-01-15 12:00 UTC → 13:00 Belgrade, CET.
      const iso = toBelgradeIsoString(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)));
      expect(iso).toMatch(/^2026-01-15T13:00:00\+01:00$/);
    });

    it('formats with +02:00 in summer', () => {
      // 2026-07-15 12:00 UTC → 14:00 Belgrade, CEST.
      const iso = toBelgradeIsoString(new Date(Date.UTC(2026, 6, 15, 12, 0, 0)));
      expect(iso).toMatch(/^2026-07-15T14:00:00\+02:00$/);
    });
  });

  describe('belgradeOffsetMinutes', () => {
    it('returns 60 in winter, 120 in summer', () => {
      expect(belgradeOffsetMinutes(new Date(Date.UTC(2026, 0, 15, 12, 0, 0)))).toBe(60);
      expect(belgradeOffsetMinutes(new Date(Date.UTC(2026, 6, 15, 12, 0, 0)))).toBe(120);
    });
  });

  describe('todayIsoBelgrade', () => {
    it('returns YYYY-MM-DD for the Belgrade wall clock', () => {
      // Use a fixed instant during a known Belgrade day.
      const fixed = new Date(Date.UTC(2026, 4, 12, 22, 0, 0)); // 22:00 UTC = 00:00 Belgrade next day in DST
      const out = todayIsoBelgrade(fixed);
      expect(out).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // 22:00 UTC on May 12 is 00:00 May 13 in Belgrade (CEST).
      expect(out).toBe('2026-05-13');
    });
  });

  describe('enumerateDates', () => {
    it('returns an ascending inclusive range', () => {
      expect(enumerateDates('2026-05-10', '2026-05-13')).toEqual([
        '2026-05-10',
        '2026-05-11',
        '2026-05-12',
        '2026-05-13',
      ]);
    });

    it('handles a single-day range', () => {
      expect(enumerateDates('2026-05-12', '2026-05-12')).toEqual(['2026-05-12']);
    });

    it('rejects reversed ranges', () => {
      expect(() => enumerateDates('2026-05-13', '2026-05-10')).toThrow(/after/);
    });
  });
});
