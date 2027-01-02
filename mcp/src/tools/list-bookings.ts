import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { type ApiClient, isRecord } from '../api.js';
import { errorResult, jsonResult } from '../result.js';

// list_bookings: GET /api/bookings?status=...&page=... (docs/api-contract.md, "List my bookings"), the
// bookings of the logged-in client or provider. It needs the token of PROXISERVICE_TOKEN. The token is
// only put in the Authorization header: never in an answer or a log.

// The six statuses of the route (server/lib/validation/booking.ts, BOOKING_STATUSES).
export const BOOKING_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;

export const listBookingsInput = {
  status: z
    .enum(BOOKING_STATUSES)
    .optional()
    .describe('Only the bookings with this status. Leave it out for all of them.'),
  page: z.number().int().min(1).max(1000).optional().describe('Page of 20 bookings, from 1.'),
};

const listBookingsArgs = z.object(listBookingsInput);
export type ListBookingsArgs = z.infer<typeof listBookingsArgs>;

export const NO_TOKEN_MESSAGE =
  'list_bookings needs a login: start the MCP server with the PROXISERVICE_TOKEN environment variable set to your ProxiService token.';
export const BAD_TOKEN_MESSAGE =
  'The token in PROXISERVICE_TOKEN is not valid or has expired: log in again and restart the MCP server with the new token.';
export const FORBIDDEN_MESSAGE =
  'Only a client or a provider account has bookings: this token belongs to another kind of account.';

function name(party: unknown): unknown {
  return isRecord(party) ? party.name : null;
}

// One booking, short: no phone number, no address and no description, even when the route sends them.
function shortBooking(booking: Record<string, unknown>) {
  return {
    id: booking.id,
    status: booking.status,
    scheduledAt: booking.scheduledAt,
    service: isRecord(booking.service) ? booking.service.title : null,
    client: name(booking.client),
    provider: name(booking.provider),
    reviewed: isRecord(booking.review),
  };
}

export async function listBookings(
  api: ApiClient,
  token: string | null,
  args: ListBookingsArgs,
): Promise<CallToolResult> {
  if (token === null) return errorResult(NO_TOKEN_MESSAGE);

  const result = await api.get('/api/bookings', {
    query: { status: args.status, page: args.page },
    token,
  });
  if (!result.ok) {
    if (result.status === 401) return errorResult(BAD_TOKEN_MESSAGE);
    if (result.status === 403) return errorResult(FORBIDDEN_MESSAGE);
    return errorResult(result.message);
  }
  if (!isRecord(result.data) || !Array.isArray(result.data.items)) {
    return errorResult('The API answered in an unexpected format.');
  }

  const { items, page, limit, total } = result.data;
  return jsonResult({
    status: args.status ?? 'ALL',
    page,
    limit,
    total,
    bookings: items.filter(isRecord).map(shortBooking),
  });
}

export function registerListBookings(
  server: McpServer,
  api: ApiClient,
  token: string | null,
): void {
  server.registerTool(
    'list_bookings',
    {
      title: 'List my bookings',
      description:
        'The bookings of the logged-in ProxiService user (client or provider), latest first, optionally only one status. Read-only. Needs PROXISERVICE_TOKEN.',
      inputSchema: listBookingsInput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    (args) => listBookings(api, token, args),
  );
}
