import { prisma } from '@/lib/prisma';

import { BLOCKING_STATUSES } from './create';

const DAY_MS = 24 * 60 * 60 * 1000;

// The times already booked of one provider on one day of Tunisia (UTC+1 all year), so that the app
// does not offer them. Only the times: never who booked. null when the provider can not be booked.
export async function takenSlots(providerId: string, day: string): Promise<string[] | null> {
  const provider = await prisma.providerProfile.findFirst({
    where: { id: providerId, status: 'APPROVED' },
    select: { id: true },
  });
  if (!provider) return null;

  const start = new Date(`${day}T00:00:00.000+01:00`);
  const bookings = await prisma.booking.findMany({
    where: {
      providerId,
      status: { in: [...BLOCKING_STATUSES] },
      scheduledAt: { gte: start, lt: new Date(start.getTime() + DAY_MS) },
    },
    select: { scheduledAt: true },
    orderBy: { scheduledAt: 'asc' },
  });
  return [...new Set(bookings.map((booking) => booking.scheduledAt.toISOString()))];
}
