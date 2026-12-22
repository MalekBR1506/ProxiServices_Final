import { prisma } from '@/lib/prisma';

import { buildEarnings, earliestNeeded, type Earnings, type Period } from './aggregate';

// The earnings of the logged-in provider, found from the user id of the token. null when the account has
// no provider profile. "all" reads every completed job; the other periods read from the oldest of the
// period and of the 6 months of the chart.
export async function loadEarnings(
  userId: string,
  period: Period,
  now: Date = new Date(),
): Promise<Earnings | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) return null;

  const since = earliestNeeded(period, now);
  const jobs = await prisma.booking.findMany({
    where: {
      providerId: profile.id,
      status: 'COMPLETED',
      completedAt: since ? { gte: since } : { not: null },
    },
    select: { completedAt: true, finalPriceMillimes: true },
  });

  return buildEarnings(
    period,
    jobs.flatMap((job) =>
      job.completedAt
        ? [{ completedAt: job.completedAt, finalPriceMillimes: job.finalPriceMillimes }]
        : [],
    ),
    now,
  );
}
