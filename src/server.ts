/**
 * MCP tool registration.
 *
 * Each tool module exports `name`, `description`, `inputSchema` (Zod), and a
 * `makeHandler(cache)` factory. We register them with `McpServer` using the
 * SDK's `tool()` API, which derives JSON Schema for the LLM from Zod.
 *
 * The MCP SDK turns thrown errors into tool-level error responses. We attach
 * a small adapter so every thrown `ToolError` lands as a structured error
 * payload rather than a generic transport failure.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { MemoCache } from './lib/cache.js';
import { isToolError } from './lib/errors.js';

import * as listCompanies from './tools/belex/listCompanies.js';
import * as getCompanyProfile from './tools/belex/getCompanyProfile.js';
import * as getQuote from './tools/belex/getQuote.js';
import * as getHistoricalPrices from './tools/belex/getHistoricalPrices.js';
import * as getIndex from './tools/belex/getIndex.js';
import * as getIndexConstituents from './tools/belex/getIndexConstituents.js';
import * as getMarketSummary from './tools/belex/getMarketSummary.js';

import * as nbsListCurrencies from './tools/nbs/listCurrencies.js';
import * as nbsGetExchangeRate from './tools/nbs/getExchangeRate.js';
import * as nbsGetExchangeRateSeries from './tools/nbs/getExchangeRateSeries.js';
import * as nbsGetReferenceRate from './tools/nbs/getReferenceRate.js';
// `nbs_get_inflation` (./tools/nbs/getInflation.js) is intentionally not
// registered: it has no working CPI source since the NBS site redesign.
// Register it again once it returns real data.

interface ToolModule {
  name: string;
  description: string;
  inputSchema: {
    // Zod schemas have a `.shape` only when ZodObject; we pass shape directly to
    // the SDK to register the input.
    shape?: Record<string, unknown>;
    parse: (v: unknown) => unknown;
  };
  makeHandler: (cache: MemoCache) => (rawInput: unknown) => Promise<unknown>;
}

const ALL_TOOLS: readonly ToolModule[] = [
  listCompanies as unknown as ToolModule,
  getCompanyProfile as unknown as ToolModule,
  getQuote as unknown as ToolModule,
  getHistoricalPrices as unknown as ToolModule,
  getIndex as unknown as ToolModule,
  getIndexConstituents as unknown as ToolModule,
  getMarketSummary as unknown as ToolModule,
  nbsListCurrencies as unknown as ToolModule,
  nbsGetExchangeRate as unknown as ToolModule,
  nbsGetExchangeRateSeries as unknown as ToolModule,
  nbsGetReferenceRate as unknown as ToolModule,
];

/**
 * Register every tool against `server`, using `cache` as the shared LRU store.
 * Returns the same `server` for chaining.
 */
export function registerTools(server: McpServer, cache: MemoCache): McpServer {
  for (const tool of ALL_TOOLS) {
    const handler = tool.makeHandler(cache);
    const shape = (tool.inputSchema as { shape?: Record<string, unknown> }).shape ?? {};

    server.tool(
      tool.name,
      tool.description,
      shape as never,
      async (args: unknown) => {
        try {
          const result = await handler(args);
          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(result, null, 2),
              },
            ],
          };
        } catch (err) {
          const payload = isToolError(err)
            ? err.toJSON()
            : {
                code: 'UPSTREAM_DOWN' as const,
                message: err instanceof Error ? err.message : String(err),
                details: {},
              };
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(payload, null, 2),
              },
            ],
          };
        }
      },
    );
  }
  return server;
}

/** Names of every registered tool — used by tests and tool docs. */
export const TOOL_NAMES: readonly string[] = ALL_TOOLS.map((t) => t.name);
