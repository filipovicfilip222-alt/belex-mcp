import { describe, expect, it } from 'vitest';
import { ToolError, isToolError, toToolError, TOOL_ERROR_CODES } from '../../src/lib/errors.js';

describe('ToolError', () => {
  it('carries code, message, and details', () => {
    const e = new ToolError('NOT_FOUND', 'no such symbol', { details: { symbol: 'XYZ' } });
    expect(e.code).toBe('NOT_FOUND');
    expect(e.message).toBe('no such symbol');
    expect(e.details).toEqual({ symbol: 'XYZ' });
    expect(e.name).toBe('ToolError');
  });

  it('serializes to a stable JSON shape', () => {
    const e = new ToolError('RATE_LIMITED', 'too many', { details: { retryAfter: 5 } });
    expect(e.toJSON()).toEqual({
      code: 'RATE_LIMITED',
      message: 'too many',
      details: { retryAfter: 5 },
    });
  });

  it('exports the full code set', () => {
    expect(TOOL_ERROR_CODES).toEqual([
      'INVALID_INPUT',
      'NOT_FOUND',
      'UPSTREAM_DOWN',
      'RATE_LIMITED',
      'STALE_CACHE',
    ]);
  });

  it('isToolError narrows correctly', () => {
    expect(isToolError(new ToolError('NOT_FOUND', 'x'))).toBe(true);
    expect(isToolError(new Error('plain'))).toBe(false);
    expect(isToolError('string')).toBe(false);
  });

  it('toToolError passes ToolError through unchanged', () => {
    const orig = new ToolError('INVALID_INPUT', 'bad');
    expect(toToolError(orig)).toBe(orig);
  });

  it('toToolError wraps non-ToolError into UPSTREAM_DOWN', () => {
    const wrapped = toToolError(new Error('boom'), 'fetching X');
    expect(wrapped.code).toBe('UPSTREAM_DOWN');
    expect(wrapped.message).toBe('fetching X');
    expect((wrapped as Error).cause).toBeInstanceOf(Error);
  });

  it('toToolError handles non-Error throws', () => {
    const wrapped = toToolError('lol');
    expect(wrapped.code).toBe('UPSTREAM_DOWN');
    expect((wrapped as Error).cause).toBeInstanceOf(Error);
  });
});
