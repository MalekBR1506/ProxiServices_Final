import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { BookingStatus } from '@/app/generated/prisma/client';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Every allowed change of status (docs/bookings.md, "Who can do each change") through the PATCH route,
// with a real token of the right role, against the real test database (npm run test:integration). The
// rules alone are in tests/bookings/transitions.test.ts, and the route with a fake database in
// tests/bookings/status-route.test.ts; these check what is really written.

beforeEach(resetDb);
afterAll(disconnectDb);

type Role = 'CLIENT' | 'PROVIDER';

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
    users: { CLIENT: client, PROVIDER: providerUser },
    tokens: {
      CLIENT: await signToken({ userId: client.id, role: 'CLIENT' }),
      PROVIDER: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    },
  };
}

type World = Awaited<ReturnType<typeof setup>>;

const DAY = 24 * 3600 * 1000;

// A booking already in the status `status`. A job can only be started from the day of the visit, so a
// booking that was accepted has its visit now; a pending one has it in the future.
function createBooking(world: World, status: BookingStatus) {
  return prisma.booking.create({
    data: {
      clientId: world.users.CLIENT.id,
      providerId: world.profile.id,
      scheduledAt: new Date(Date.now() + (status === 'PENDING' ? 10 * DAY : 0)),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
}

function change(world: World, role: Role, bookingId: string, status: BookingStatus) {
  return statusRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${world.tokens[role]}`,
      },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

const DATES = ['acceptedAt', 'startedAt', 'completedAt'] as const;

describe('PATCH /api/bookings/[id]/status: every allowed change (real database)', () => {
  it.each([
    ['PENDING', 'ACCEPTED', 'PROVIDER', 'acceptedAt', 'BOOKING_ACCEPTED'],
    ['PENDING', 'DECLINED', 'PROVIDER', null, 'BOOKING_DECLINED'],
    ['PENDING', 'CANCELLED', 'CLIENT', null, 'BOOKING_CANCELLED'],
    ['ACCEPTED', 'IN_PROGRESS', 'PROVIDER', 'startedAt', 'BOOKING_STARTED'],
    ['ACCEPTED', 'CANCELLED', 'CLIENT', null, 'BOOKING_CANCELLED'],
    ['IN_PROGRESS', 'COMPLETED', 'PROVIDER', 'completedAt', 'BOOKING_COMPLETED'],
  ] as const)(
    '%s to %s by the %s is saved, and the other party is told',
    async (from, to, role, dateField, type) => {
      const world = await setup();
      const { id } = await createBooking(world, from);

      const response = await change(world, role, id, to);

      expect(response.status).toBe(200);
      expect((await response.json()).booking.status).toBe(to);
      const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
      expect(saved.status).toBe(to);
      // Only the date of this change is written.
      expect(DATES.filter((field) => saved[field] !== null)).toEqual(dateField ? [dateField] : []);
      const other = world.users[role === 'CLIENT' ? 'PROVIDER' : 'CLIENT'];
      const notifications = await prisma.notification.findMany();
      expect(notifications.map(({ userId, type }) => ({ userId, type }))).toEqual([
        { userId: other.id, type },
      ]);
    },
  );

  it('goes through the whole job: pending, accepted, in progress, completed', async () => {
    const world = await setup();
    const { id } = await createBooking(world, 'PENDING');

    expect((await change(world, 'PROVIDER', id, 'ACCEPTED')).status).toBe(200);
    // The day of the visit arrives.
    await prisma.booking.update({ where: { id }, data: { scheduledAt: new Date() } });
    expect((await change(world, 'PROVIDER', id, 'IN_PROGRESS')).status).toBe(200);
    expect((await change(world, 'PROVIDER', id, 'COMPLETED')).status).toBe(200);

    const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('COMPLETED');
    expect(DATES.filter((field) => saved[field] === null)).toEqual([]);
    expect(await prisma.notification.count({ where: { userId: world.users.CLIENT.id } })).toBe(3);
  });
});
