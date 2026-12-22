import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ApiClient } from './api.js';
import { registerSearchProviders } from './tools/search-providers.js';

export const SERVER_NAME = 'proxiservice';
export const SERVER_VERSION = '0.1.0';

// The MCP server with all its tools. Every tool is read-only: it only calls GET routes through `api`.
export function createServer(api: ApiClient): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerSearchProviders(server, api);
  return server;
}
