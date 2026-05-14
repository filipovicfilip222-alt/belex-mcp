#!/usr/bin/env node
/**
 * belex-mcp — MCP server entrypoint.
 *
 * Reads JSON-RPC over stdio, dispatches Belex/NBS tool calls. Suitable for
 * launching from Claude Desktop, Cursor, or any MCP-aware client.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { registerTools } from './server.js';
import { createCache } from './lib/cache.js';

async function main(): Promise<void> {
  const cache = createCache();

  const server = new McpServer({
    name: 'belex-mcp',
    version: '0.0.1',
  });

  registerTools(server, cache);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  // Failures during startup should be visible on stderr; stdout is reserved
  // for the MCP transport.
  // eslint-disable-next-line no-console
  console.error('belex-mcp: fatal startup error', err);
  process.exit(1);
});
