import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import type { ApiClient } from './api.js';
import { registerGetProvider } from './tools/get-provider.js';
import { registerListBookings } from './tools/list-bookings.js';
import { registerSearchProviders } from './tools/search-providers.js';

export const SERVER_NAME = 'proxiservice';
export const SERVER_VERSION = '0.1.0';

// The MCP server with all its tools. Every tool is read-only: it only calls GET routes through `api`.
// `token` (from PROXISERVICE_TOKEN, or null) is used only by list_bookings.
export function createServer(api: ApiClient, token: string | null = null): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerSearchProviders(server, api);
  registerGetProvider(server, api);
  registerListBookings(server, api, token);
  return server;
}
