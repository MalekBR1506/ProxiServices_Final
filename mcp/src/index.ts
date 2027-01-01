#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createApiClient } from './api.js';
import { getApiUrl, getToken } from './config.js';
import { createServer } from './server.js';

// ProxiService MCP server (read-only), over stdio. An AI tool starts it as a child process and talks to
// it through stdin and stdout, so NOTHING else may be written to stdout: logs go to stderr.
async function main(): Promise<void> {
  const apiUrl = getApiUrl();
  const token = getToken();
  const server = createServer(createApiClient(apiUrl), token);

  await server.connect(new StdioServerTransport());
  // Only whether a token is set is logged, never the token itself.
  const login = token === null ? 'no token (list_bookings will say it needs one)' : 'token set';
  console.error(`[proxiservice-mcp] started (read-only), API: ${apiUrl}, ${login}`);
}

main().catch((error: unknown) => {
  console.error(
    '[proxiservice-mcp] could not start:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
