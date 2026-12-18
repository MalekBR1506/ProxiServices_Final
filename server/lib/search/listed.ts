import type { Prisma } from '@/app/generated/prisma/client';

// THE rule of which providers the public can see (docs/api-contract.md): an `APPROVED` provider with
// at least one service. The search (`GET /api/providers`) and the public page of one provider
// (`GET /api/providers/{id}`) both use it, so a provider that is not in the search can not be opened
// by its id either. A `PENDING` or `SUSPENDED` provider, one without a service, and an id that does
// not exist are all the same for the public: not found.
export const listedWhere = {
  status: 'APPROVED',
  services: { some: {} },
} satisfies Prisma.ProviderProfileWhereInput;
