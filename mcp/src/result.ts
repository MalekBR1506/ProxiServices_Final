import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

// What a tool answers: short JSON as text, or a short error sentence. Tools never throw to the client.

export function jsonResult(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

export function errorResult(message: string): CallToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}
