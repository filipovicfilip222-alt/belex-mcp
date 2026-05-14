/**
 * Structured errors crossed across tool boundaries.
 *
 * See ADR 0004 for the rationale. Every error a tool can throw is a `ToolError`
 * with one of the five codes defined by `ToolErrorCode`. The MCP SDK turns a
 * thrown error into a tool-level error response, so the LLM client sees the
 * `code` field and can recover.
 */

export const TOOL_ERROR_CODES = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'UPSTREAM_DOWN',
  'RATE_LIMITED',
  'STALE_CACHE',
] as const;

export type ToolErrorCode = (typeof TOOL_ERROR_CODES)[number];

export interface ToolErrorDetails {
  /** Free-form key/value context that is safe to surface to the LLM. */
  readonly [key: string]: string | number | boolean | null | undefined;
}

/**
 * The single error type that every tool boundary throws.
 *
 * Always include enough context in `message` for an LLM to recover or relay to
 * the user. Put non-string context in `details`. Wrap the original failure in
 * `cause` so logs retain the stack; the client only sees `code`, `message`,
 * and `details`.
 */
export class ToolError extends Error {
  public readonly code: ToolErrorCode;
  public readonly details: ToolErrorDetails;

  constructor(
    code: ToolErrorCode,
    message: string,
    options: { cause?: unknown; details?: ToolErrorDetails } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ToolError';
    this.code = code;
    this.details = options.details ?? {};
  }

  /**
   * Stable JSON shape returned to the LLM. Keep this lean — anything in here
   * is part of the public contract.
   */
  public toJSON(): { code: ToolErrorCode; message: string; details: ToolErrorDetails } {
    return { code: this.code, message: this.message, details: this.details };
  }
}

/**
 * Narrow an unknown thrown value into a `ToolError`. If it already is one,
 * return as-is; otherwise wrap as `UPSTREAM_DOWN` with a generic message so
 * we never leak raw stack traces to the LLM.
 */
export function toToolError(err: unknown, fallbackMessage = 'Upstream request failed'): ToolError {
  if (err instanceof ToolError) return err;
  const cause = err instanceof Error ? err : new Error(String(err));
  return new ToolError('UPSTREAM_DOWN', fallbackMessage, { cause });
}

/** Type guard. */
export function isToolError(err: unknown): err is ToolError {
  return err instanceof ToolError;
}
