import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser } from './db';

// A world for the tests of the case file: an admin, a provider, a client, an accepted booking and a
// report that the client made about it at `reportAt`. Used by tests/integration/.
export async function disputeWorld(reportAt: Date = new Date()) {
  const { user: admin } = await createUser({ role: 'ADMIN', name: 'Admin' });
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Plombier' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Cliente' });
  const { user: stranger } = await createUser({ name: 'Autre Client' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status: 'ACCEPTED',
      createdAt: new Date('2027-01-01T10:00:00.000Z'),
      acceptedAt: new Date('2027-01-01T12:00:00.000Z'),
    },
  });
  const report = await prisma.report.create({
    data: {
      reporterId: client.id,
      bookingId: booking.id,
      reason: 'NO_SHOW',
      description: 'Il ne est pas venu.',
      createdAt: reportAt,
    },
  });
  return {
    admin,
    providerUser,
    profile,
    client,
    stranger,
    booking,
    report,
    tokens: {
      admin: await signToken({ userId: admin.id, role: 'ADMIN' }),
      client: await signToken({ userId: client.id, role: 'CLIENT' }),
      provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
      stranger: await signToken({ userId: stranger.id, role: 'CLIENT' }),
    },
  };
}

export const json = (token: string | undefined, method: string, body?: unknown): RequestInit => ({
  method,
  headers: {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});
