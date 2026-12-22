#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createApiClient } from './api.js';
import { getApiUrl } from './config.js';
import { createServer } from './server.js';

// ProxiService MCP server (read-only), over stdio. An AI tool starts it as a child process and talks to
// it through stdin and stdout, so NOTHING else may be written to stdout: logs go to stderr.
async function main(): Promise<void> {
  const apiUrl = getApiUrl();
  const server = createServer(createApiClient(apiUrl));

  await server.connect(new StdioServerTransport());
  console.error(`[proxiservice-mcp] started (read-only), API: ${apiUrl}`);
}

main().catch((error: unknown) => {
  console.error(
    '[proxiservice-mcp] could not start:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
