#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { getApiUrl } from './config.js';

// ProxiService MCP server (read-only), over stdio. An AI tool starts it as a child process and talks to
// it through stdin and stdout, so NOTHING else may be written to stdout: logs go to stderr.
//
// Step 1 of the task: the server starts and introduces itself. It has no tools yet; the next steps add
// tools that only call GET routes of the ProxiService API (PROXISERVICE_API_URL).
export const SERVER_NAME = 'proxiservice';
export const SERVER_VERSION = '0.1.0';

async function main(): Promise<void> {
  const apiUrl = getApiUrl();
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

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
