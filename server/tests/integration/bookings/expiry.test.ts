import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { BookingStatus, Role } from '@/app/generated/prisma/client';
import { GET as notificationsRoute } from '@/app/api/notifications/route';
import { GET as takenSlotsRoute } from '@/app/api/providers/[id]/taken-slots/route';
import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// Expiry of unanswered requests (docs/bookings.md, "Expiry") against the real test database. There
// is no scheduled job, so what matters is that every route that shows or takes a booking expires it
// first. The exact limits are in tests/bookings/expire.test.ts.

beforeEach(resetDb);
afterAll(disconnectDb);

const HOUR = 60 * 60 * 1000;
const fromNow = (hours: number) => new Date(Date.now() + hours * HOUR);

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
  const token = (userId: string, role: Role) => signToken({ userId, role });
  return {
    profile,
    client,
    clientToken: await token(client.id, 'CLIENT'),
    providerToken: await token(providerUser.id, 'PROVIDER'),
  };
}

type World = Awaited<ReturnType<typeof setup>>;

// A request written straight to the table, so that it can be as old as a test needs.
function request(
  world: World,
  {
    sentHoursAgo = 25,
    visitInHours = 240,
    visit,
    status = 'PENDING',
  }: {
    sentHoursAgo?: number;
    visitInHours?: number;
    visit?: Date;
    status?: BookingStatus;
  } = {},
) {
  return prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId: world.client.id,
      providerId: world.profile.id,
      createdAt: fromNow(-sentHoursAgo),
      scheduledAt: visit ?? fromNow(visitInHours),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status,
    },
  });
}

const authorized = (token: string) => ({ Authorization: `Bearer ${token}` });

async function list(token: string): Promise<{ id: string; status: string }[]> {
  const response = await listRoute(
    new Request('http://localhost/api/bookings', { headers: authorized(token) }),
  );
  expect(response.status).toBe(200);
  return (await response.json()).items;
}

async function detail(token: string, id: string): Promise<{ status: string }> {
  const response = await detailRoute(
    new Request(`http://localhost/api/bookings/${id}`, { headers: authorized(token) }),
    { params: Promise.resolve({ id }) },
  );
  expect(response.status).toBe(200);
  return (await response.json()).booking;
}

const statusOf = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;

const notificationsOfClient = (world: World) =>
  prisma.notification.findMany({ where: { userId: world.client.id } });

describe('expiry when bookings are read', () => {
  it.each(['clientToken', 'providerToken'] as const)(
    'shows a request older than 24 h as EXPIRED in the list (%s)',
    async (who) => {
      const world = await setup();
      const due = await request(world);
      const fresh = await request(world, { sentHoursAgo: 23, visitInHours: 241 });

      const statuses = new Map((await list(world[who])).map((item) => [item.id, item.status]));

      expect(statuses.get(due.id)).toBe('EXPIRED');
      expect(statuses.get(fresh.id)).toBe('PENDING');
    },
  );

  it.each(['clientToken', 'providerToken'] as const)(
    'shows a due request as EXPIRED in its detail (%s)',
    async (who) => {
      const world = await setup();
      const due = await request(world);

      expect((await detail(world[who], due.id)).status).toBe('EXPIRED');
      expect(await statusOf(due.id)).toBe('EXPIRED');
    },
  );

  it('expires a request whose visit is less than 2 h away, well before 24 h', async () => {
    const world = await setup();
    const soon = await request(world, { sentHoursAgo: 3, visitInHours: 1 });
    const later = await request(world, { sentHoursAgo: 3, visitInHours: 3 });

    await list(world.clientToken);

    expect(await statusOf(soon.id)).toBe('EXPIRED');
    expect(await statusOf(later.id)).toBe('PENDING');
  });

  it.each(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED', 'CANCELLED'] as const)(
    'never expires a booking that is %s, however old',
    async (status) => {
      const world = await setup();
      const booking = await request(world, { sentHoursAgo: 72, visitInHours: 1, status });

      await list(world.clientToken);

      expect(await statusOf(booking.id)).toBe(status);
      expect(await notificationsOfClient(world)).toEqual([]);
    },
  );

  it('tells the client once when several reads arrive together', async () => {
    const world = await setup();
    const due = await request(world);

    await Promise.all([
      list(world.clientToken),
      list(world.providerToken),
      detail(world.clientToken, due.id),
      detail(world.providerToken, due.id),
    ]);

    expect((await notificationsOfClient(world)).map((item) => item.type)).toEqual([
      'BOOKING_EXPIRED',
    ]);
  });
});

describe('expiry when the taken times or the notifications are read', () => {
  it('does not show the time of a due request as taken', async () => {
    const world = await setup();
    const due = await request(world);
    // The day in Tunisia time (UTC+1).
    const day = new Date(due.scheduledAt.getTime() + HOUR).toISOString().slice(0, 10);

    const response = await takenSlotsRoute(
      new Request(`http://localhost/api/providers/${world.profile.id}/taken-slots?day=${day}`),
      { params: Promise.resolve({ id: world.profile.id }) },
    );

    expect(response.status).toBe(200);
    expect(await statusOf(due.id)).toBe('EXPIRED');
  });

  it('has the BOOKING_EXPIRED notification in the list before any booking was read', async () => {
    const world = await setup();
    const due = await request(world);

    const response = await notificationsRoute(
      new Request('http://localhost/api/notifications', {
        headers: authorized(world.clientToken),
      }),
    );

    expect(response.status).toBe(200);
    expect((await response.json()).items.map((item: { type: string }) => item.type)).toEqual([
      'BOOKING_EXPIRED',
    ]);
    expect(await statusOf(due.id)).toBe('EXPIRED');
  });
});

describe('expiry when a slot is booked', () => {
  it('frees the slot of a due request that nothing has read yet', async () => {
    const world = await setup();
    // A valid slot (10:00 Tunisia time, 09:00Z, in 10 days): the creation only accepts those.
    const visit = fromNow(240);
    visit.setUTCHours(9, 0, 0, 0);
    const due = await request(world, { visit });

    const response = await createRoute(
      new Request('http://localhost/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authorized(world.clientToken) },
        body: JSON.stringify({
          providerId: world.profile.id,
          scheduledAt: due.scheduledAt.toISOString(),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau.',
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(await statusOf(due.id)).toBe('EXPIRED');
  });
});
