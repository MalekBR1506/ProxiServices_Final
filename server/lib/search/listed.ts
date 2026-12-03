import type { Prisma } from '../../app/generated/prisma/client';

// What "listed" means for a provider: it has at least one service. Search (searchProviders) and the
// provider count of each category (GET /api/categories) both use this one rule, so the number shown
// on a category is the number of providers that search finds for it.
export const listedProvider = {
  services: { some: {} },
} satisfies Prisma.ProviderProfileWhereInput;
