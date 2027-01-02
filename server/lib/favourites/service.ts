import { providerBadgesFor } from '@/lib/badges/batch';
import { prisma } from '@/lib/prisma';
import { listedWhere } from '@/lib/search/listed';
import { providerSelect, toItem } from '@/lib/search/query';
import { DEFAULT_LIMIT, type FavouritesQuery } from '@/lib/validation/favourite';

// The favourites of a client (docs/api-contract.md, "Favourites"). `providerId` is always the id of
// the provider PROFILE, the same id as /api/providers/{id}.

// The favourites of the user, newest first, each as the same provider item as the search results.
// Only the providers that are listed (listed.ts) are shown: a favourite whose provider was suspended or
// has no service any more is kept in the database but not shown, and `total` does not count it.
export async function listFavourites(userId: string, query: FavouritesQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where = { userId, provider: listedWhere };

  const [total, rows] = await Promise.all([
    prisma.favourite.count({ where }),
    prisma.favourite.findMany({
      where,
      select: { provider: { select: providerSelect } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  // The same badges as in the search, for the providers of this page (3 grouped queries).
  const badges = await providerBadgesFor(rows.map((row) => row.provider.id));
  const items = rows.map((row) => ({
    ...toItem(row.provider),
    badges: badges.get(row.provider.id) ?? [],
  }));
  return { items, page, limit, total };
}

export type AddResult = { kind: 'saved' } | { kind: 'not-found' };

// Saves a provider as a favourite. Safe to call twice: the second call changes nothing. A provider
// that does not exist or is not listed is `not-found`, like the public page of a provider.
export async function addFavourite(userId: string, providerId: string): Promise<AddResult> {
  const provider = await prisma.providerProfile.findFirst({
    where: { id: providerId, ...listedWhere },
    select: { id: true },
  });
  if (provider === null) return { kind: 'not-found' };

  try {
    await prisma.favourite.upsert({
      where: { userId_providerId: { userId, providerId } },
      create: { userId, providerId },
      update: {},
    });
  } catch (error) {
    // Two requests at the same time: the other one created it first (unique index). It is saved.
    if (!(
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    )) {
      throw error;
    }
  }
  return { kind: 'saved' };
}

// Removes a favourite. Safe to call twice, and for a provider that is not a favourite (or does not
// exist any more): nothing to remove is not an error.
export async function removeFavourite(userId: string, providerId: string): Promise<void> {
  await prisma.favourite.deleteMany({ where: { userId, providerId } });
}
