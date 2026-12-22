import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

import { createApiClient, type ApiClient, type FetchLike } from '../api.js';
import { createServer } from '../server.js';

// A fake HTTP layer for the tests: no API server and no database. Each path answers a fixed status and
// body; every request is recorded so a test can check the method, the URL and the headers.

export const BASE_URL = 'http://api.test';

export interface Call {
  url: URL;
  method: string | undefined;
  headers: Record<string, string>;
}

export type Route = { status: number; body: unknown } | 'network-error';

export function fakeApi(routes: Record<string, Route>): { api: ApiClient; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    const url = new URL(input);
    calls.push({
      url,
      method: init.method,
      headers: { ...(init.headers as Record<string, string>) },
    });
    const route = routes[url.pathname];
    if (route === 'network-error') throw new TypeError('fetch failed');
    if (!route)
      return Response.json(
        { error: { code: 'NOT_FOUND', message: 'Not found.' } },
        { status: 404 },
      );
    return Response.json(route.body, { status: route.status });
  };
  return { api: createApiClient(BASE_URL, fetchImpl), calls };
}

// The text of a tool result (every tool answers one text block).
export function textOf(result: CallToolResult): string {
  const block = result.content[0];
  if (block?.type !== 'text') throw new Error('Expected a text result');
  return block.text;
}

// A real MCP client connected in memory to the server: the same path as an AI tool, without stdio.
export async function connect(api: ApiClient, token: string | null = null): Promise<Client> {
  const server = createServer(api, token);
  const client = new Client({ name: 'test', version: '0.0.0' });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}
