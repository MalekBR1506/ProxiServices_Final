import type { Prisma } from '../../app/generated/prisma/client';

// What "listed" means for a provider: it is APPROVED by an admin and has at least one service. Search
// (searchProviders) and the provider count of each category (GET /api/categories) both use this one
// rule, so the number shown on a category is the number of providers that search finds for it. A
// PENDING or SUSPENDED provider is never listed or counted.
export const listedProvider = {
  status: 'APPROVED',
  services: { some: {} },
} satisfies Prisma.ProviderProfileWhereInput;
