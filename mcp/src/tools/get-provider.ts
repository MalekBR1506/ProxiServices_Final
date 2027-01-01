import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { type ApiClient, isRecord } from '../api.js';
import { errorResult, jsonResult } from '../result.js';
import { UNTRUSTED_NOTE, untrusted } from '../untrusted.js';

// get_provider: GET /api/providers/{id}, the public page of one provider (docs/api-contract.md,
// "Public provider"). No login. The route never sends the phone or the email. The bio, the service
// descriptions and the review comments are written by users: they come as `untrustedText`
// (untrusted.ts).

export const getProviderInput = {
  // Ids are cuids. Only letters, digits, - and _ are accepted, so the id can never change the path.
  id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,64}$/, 'A provider id has only letters, digits, - and _')
    .describe('The provider id, as given by search_providers.'),
};

const getProviderArgs = z.object(getProviderInput);
export type GetProviderArgs = z.infer<typeof getProviderArgs>;

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function shortProvider(provider: Record<string, unknown>) {
  return {
    id: provider.id,
    name: provider.name,
    bio: untrusted(provider.bio),
    delegation: provider.delegation,
    ratingAvg: provider.ratingAvg,
    ratingCount: provider.ratingCount,
    categories: list(provider.categories).map((category) => category.slug),
    services: list(provider.services).map((service) => ({
      title: service.title,
      description: untrusted(service.description),
      priceMin: service.priceMin,
      priceMax: service.priceMax,
      durationMin: service.durationMin,
    })),
    ratingBreakdown: provider.ratingBreakdown,
    // The route sends only the first name of each author.
    latestReviews: list(provider.reviews).map((review) => ({
      rating: review.rating,
      comment: untrusted(review.comment),
      authorName: review.authorName,
      createdAt: review.createdAt,
    })),
  };
}

export async function getProvider(api: ApiClient, args: GetProviderArgs): Promise<CallToolResult> {
  const result = await api.get(`/api/providers/${encodeURIComponent(args.id)}`);
  if (!result.ok) {
    if (result.status === 404) return errorResult(`No listed provider has the id "${args.id}".`);
    return errorResult(result.message);
  }
  if (!isRecord(result.data)) return errorResult('The API answered in an unexpected format.');
  return jsonResult(shortProvider(result.data));
}

export function registerGetProvider(server: McpServer, api: ApiClient): void {
  server.registerTool(
    'get_provider',
    {
      title: 'Get a provider',
      description: `The public details of one ProxiService provider: bio, area, trades, services with prices (DT), rating and the latest reviews. Read-only. ${UNTRUSTED_NOTE}`,
      inputSchema: getProviderInput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    (args) => getProvider(api, args),
  );
}
