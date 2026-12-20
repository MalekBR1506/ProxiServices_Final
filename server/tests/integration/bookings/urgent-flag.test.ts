import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The urgent flag of a booking against the real test database: it is false unless it was set, and the
// booking routes send it. (Setting it from the request comes with the form, in a later step.)

beforeEach(resetDb);
afterAll(disconnectDb);

async function setup() {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  return {
    profile,
    client,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const authorized = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('the urgent flag of a booking (real database)', () => {
  it('is false for a booking created without it', async () => {
    const { profile, client, clientToken } = await setup();
    // A valid slot: 10:00 Tunisia time (09:00Z), in 10 days.
    const visit = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    visit.setUTCHours(9, 0, 0, 0);

    const response = await createRoute(
      new Request('http://localhost/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authorized(clientToken) },
        body: JSON.stringify({
          providerId: profile.id,
          scheduledAt: visit.toISOString(),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        }),
      }),
    );

    expect(response.status).toBe(201);
    const { booking } = await response.json();
    expect(booking.urgent).toBe(false);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.urgent).toBe(false);
    expect(stored.clientId).toBe(client.id);
  });

  it('is sent as true by the detail and the list, to both parties', async () => {
    const { profile, client, clientToken, providerToken } = await setup();
    const urgent = await prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: profile.id,
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite d’eau, urgent.',
        urgent: true,
      },
    });

    for (const token of [clientToken, providerToken]) {
      const detail = await detailRoute(
        new Request(`http://localhost/api/bookings/${urgent.id}`, { headers: authorized(token) }),
        { params: Promise.resolve({ id: urgent.id }) },
      );
      expect(detail.status).toBe(200);
      expect((await detail.json()).booking.urgent).toBe(true);

      const list = await listRoute(
        new Request('http://localhost/api/bookings', { headers: authorized(token) }),
      );
      expect((await list.json()).items.map((item: { urgent: boolean }) => item.urgent)).toEqual([
        true,
      ]);
    }
  });
});
