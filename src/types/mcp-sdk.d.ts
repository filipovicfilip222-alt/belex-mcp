/**
 * Minimal ambient declarations for `@modelcontextprotocol/sdk` v1.29.x.
 *
 * The SDK ships compiled JavaScript without `.d.ts` files at this version, so
 * we declare the narrow surface we actually call. This declaration is the
 * smallest possible — covering only `McpServer` and `StdioServerTransport` —
 * and is independent of the SDK's internal type layout, so SDK refactors do
 * not require us to touch this file.
 *
 * Replace this with `@types/modelcontextprotocol__sdk` if/when published, or
 * remove entirely when the SDK ships its own types.
 */

declare module '@modelcontextprotocol/sdk/server/mcp.js' {
  export class McpServer {
    constructor(info: { name: string; version: string });
    tool(
      name: string,
      description: string,
      inputShape: Record<string, unknown>,
      handler: (args: unknown) => Promise<{
        isError?: boolean;
        content: Array<{ type: 'text'; text: string }>;
      }>,
    ): void;
    connect(transport: unknown): Promise<void>;
  }
}

declare module '@modelcontextprotocol/sdk/server/stdio.js' {
  export class StdioServerTransport {
    constructor();
  }
}
