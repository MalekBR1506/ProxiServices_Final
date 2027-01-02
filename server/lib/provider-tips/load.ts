import { prisma } from '@/lib/prisma';

import { PENDING_TOO_LONG_HOURS, type ProviderNumbers } from './rules';

const HOUR_MS = 60 * 60 * 1000;

// The numbers of the logged-in provider, found from the user id of the token (never from the request).
// null when the account has no provider profile. Everything is counted by the database.
export async function loadProviderNumbers(
  userId: string,
  now: Date = new Date(),
): Promise<ProviderNumbers | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      status: true,
      bio: true,
      latitude: true,
      longitude: true,
      ratingAvg: true,
      ratingCount: true,
      _count: { select: { categories: true, services: true } },
    },
  });
  if (!profile) return null;

  const staleBefore = new Date(now.getTime() - PENDING_TOO_LONG_HOURS * HOUR_MS);
  const [pricedServices, stalePending, answered, declined, completed] = await Promise.all([
    prisma.service.count({
      where: {
        providerId: profile.id,
        OR: [{ priceMin: { not: null } }, { priceMax: { not: null } }],
      },
    }),
    prisma.booking.count({
      where: { providerId: profile.id, status: 'PENDING', createdAt: { lte: staleBefore } },
    }),
    prisma.booking.count({
      where: {
        providerId: profile.id,
        status: { in: ['ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED'] },
      },
    }),
    prisma.booking.count({ where: { providerId: profile.id, status: 'DECLINED' } }),
    prisma.booking.count({ where: { providerId: profile.id, status: 'COMPLETED' } }),
  ]);

  return {
    status: profile.status,
    bioLength: profile.bio.trim().length,
    hasLocation: profile.latitude !== null && profile.longitude !== null,
    categories: profile._count.categories,
    services: profile._count.services,
    pricedServices,
    ratingAvg: profile.ratingAvg,
    ratingCount: profile.ratingCount,
    stalePending,
    answered,
    declined,
    completed,
  };
}
