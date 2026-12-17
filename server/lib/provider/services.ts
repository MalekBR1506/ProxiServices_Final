import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { ServiceInput } from '@/lib/validation/provider';

// The services of the logged-in provider (docs/api-contract.md, "Provider services"). The owner is
// always found from the logged-in user (`userId`): the provider id is never taken from the client.

const serviceSelect = {
  id: true,
  categoryId: true,
  title: true,
  description: true,
  priceMin: true,
  priceMax: true,
  durationMin: true,
} satisfies Prisma.ServiceSelect;

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>;

export type ServiceObject = {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  priceMin: number | null;
  priceMax: number | null;
  durationMin: number | null;
};

// Prices are numbers in DT (like the public search), `null` when the provider gave none.
function toService(row: ServiceRow): ServiceObject {
  return {
    id: row.id,
    categoryId: row.categoryId,
    title: row.title,
    description: row.description,
    priceMin: row.priceMin?.toNumber() ?? null,
    priceMax: row.priceMax?.toNumber() ?? null,
    durationMin: row.durationMin,
  };
}

export type ListResult = { kind: 'listed'; services: ServiceObject[] } | { kind: 'not-found' };

// Every service of the provider whose user id is `userId`, sorted by title.
export async function listServices(userId: string): Promise<ListResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  const rows = await prisma.service.findMany({
    where: { providerId: profile.id },
    select: serviceSelect,
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
  });
  return { kind: 'listed', services: rows.map(toService) };
}

export type CreateResult =
  | { kind: 'created'; service: ServiceObject }
  | { kind: 'not-found' }
  | { kind: 'unknown-category'; id: string };

export async function createService(userId: string, input: ServiceInput): Promise<CreateResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  // A category that does not exist is a 400 for the client, not a 500 from the foreign key.
  const category = await prisma.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (category === null) return { kind: 'unknown-category', id: input.categoryId };

  const row = await prisma.service.create({
    data: {
      providerId: profile.id,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      priceMin: input.priceMin ?? null,
      priceMax: input.priceMax ?? null,
      durationMin: input.durationMin ?? null,
    },
    select: serviceSelect,
  });
  return { kind: 'created', service: toService(row) };
}
