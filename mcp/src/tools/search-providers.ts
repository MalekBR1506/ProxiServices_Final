import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { type ApiClient, isRecord } from '../api.js';
import { errorResult, jsonResult } from '../result.js';

// search_providers: GET /api/providers with the parameters that route really accepts
// (server/lib/search/params.ts): `category` is a category slug and `delegation` a delegation name,
// exact spelling. `near` is sent as `delegation`. The route also accepts q, lat, lng, radius and sort;
// this tool does not need them.

export const searchProvidersInput = {
  category: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe(
      'The trade: a category slug (plumbing, electricity, ac-repair, carpentry, painting, cleaning, locksmith, appliances) or its French, English or Arabic name.',
    ),
  near: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe(
      'A delegation of Greater Tunis, as spelled in the app, for example "Ben Arous", "La Marsa", "Ariana Ville".',
    ),
  page: z.number().int().min(1).max(100).optional().describe('Page of 12 results, from 1.'),
};

const searchArgs = z.object(searchProvidersInput);
export type SearchProvidersArgs = z.infer<typeof searchArgs>;

interface Category {
  slug: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
}

// Lower case, no accents, no extra spaces: "Électricité " and "electricite" are the same.
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function readCategories(data: unknown): Category[] {
  if (!isRecord(data) || !Array.isArray(data.items)) return [];
  return data.items.filter(
    (item): item is Category =>
      isRecord(item) &&
      typeof item.slug === 'string' &&
      typeof item.nameFr === 'string' &&
      typeof item.nameEn === 'string' &&
      typeof item.nameAr === 'string',
  );
}

// The slug of the category the user named, or null when no category has that slug or name.
export function findCategory(categories: Category[], wanted: string): string | null {
  const key = normalize(wanted);
  const match = categories.find((category) =>
    [category.slug, category.nameFr, category.nameEn, category.nameAr].some(
      (name) => normalize(name) === key,
    ),
  );
  return match?.slug ?? null;
}

// Only what helps choose a provider. The route already leaves out the phone and the email.
function shortProvider(item: Record<string, unknown>) {
  const services = Array.isArray(item.services) ? item.services.filter(isRecord) : [];
  const categories = Array.isArray(item.categories) ? item.categories.filter(isRecord) : [];
  return {
    id: item.id,
    name: item.name,
    delegation: item.delegation,
    ratingAvg: item.ratingAvg,
    ratingCount: item.ratingCount,
    categories: categories.map((category) => category.slug),
    services: services.map((service) => ({
      title: service.title,
      priceMin: service.priceMin,
      priceMax: service.priceMax,
    })),
    ...(typeof item.distanceKm === 'number' ? { distanceKm: item.distanceKm } : {}),
  };
}

export async function searchProviders(
  api: ApiClient,
  args: SearchProvidersArgs,
): Promise<CallToolResult> {
  let category: string | undefined;
  if (args.category) {
    const list = await api.get('/api/categories');
    if (!list.ok) return errorResult(list.message);
    const categories = readCategories(list.data);
    const slug = findCategory(categories, args.category);
    if (slug === null) {
      const known = categories.map((item) => item.slug).join(', ');
      return errorResult(`Unknown category "${args.category}". Known categories: ${known}.`);
    }
    category = slug;
  }

  const result = await api.get('/api/providers', {
    query: { category, delegation: args.near, page: args.page },
  });
  if (!result.ok) return errorResult(result.message);
  if (!isRecord(result.data) || !Array.isArray(result.data.items)) {
    return errorResult('The API answered in an unexpected format.');
  }

  const { items, page, total, hasMore } = result.data;
  return jsonResult({
    filters: { category: category ?? null, delegation: args.near ?? null },
    page,
    total,
    hasMore,
    providers: items.filter(isRecord).map(shortProvider),
  });
}

export function registerSearchProviders(server: McpServer, api: ApiClient): void {
  server.registerTool(
    'search_providers',
    {
      title: 'Search providers',
      description:
        'Find listed ProxiService providers by trade and by area (a delegation of Greater Tunis). Read-only. Returns at most 12 providers per page, best rated first.',
      inputSchema: searchProvidersInput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    (args) => searchProviders(api, args),
  );
}
