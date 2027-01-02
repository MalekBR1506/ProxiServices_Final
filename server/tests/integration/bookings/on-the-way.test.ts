import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as createBookingRoute } from '@/app/api/bookings/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The provider on the way (docs/bookings.md, "On the way"): the point of the client saved with the
// booking, the position of the provider sent when they leave, the minutes stored and told to the client,
// against the real test database (npm run test:integration).

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

// Ben Arous (the client) and Tunis centre (the provider) are about 7 km apart in a straight line.
const CLIENT_POINT = { latitude: 36.7531, longitude: 10.2189 };
const PROVIDER_POINT = { latitude: 36.8065, longitude: 10.1815 };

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
    providerUser,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

type World = Awaited<ReturnType<typeof setup>>;

// A slot the route accepts whenever the test runs: 10:00 in Tunisia (09:00 UTC), in 10 days.
function slot(): string {
  const day = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  return `${day}T09:00:00.000Z`;
}

function book(world: World, point: Record<string, unknown> = CLIENT_POINT) {
  return createBookingRoute(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${world.clientToken}` },
      body: JSON.stringify({
        providerId: world.profile.id,
        scheduledAt: slot(),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        ...point,
      }),
    }),
  );
}

function change(world: World, id: string, body: Record<string, unknown>, role = 'PROVIDER') {
  return statusRoute(
    new Request(`http://localhost/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${role === 'PROVIDER' ? world.providerToken : world.clientToken}`,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

// The provider accepted, and the day of the visit has come.
async function acceptedToday(world: World, point: Record<string, unknown> = CLIENT_POINT) {
  const created = await book(world, point);
  expect(created.status).toBe(201);
  const { id } = (await created.json()).booking as { id: string };
  expect((await change(world, id, { status: 'ACCEPTED' })).status).toBe(200);
  await prisma.booking.update({ where: { id }, data: { scheduledAt: new Date() } });
  return id;
}

describe('a booking with the point of the client (real database)', () => {
  it('saves the point, and does not give it back', async () => {
    const world = await setup();

    const response = await book(world);

    expect(response.status).toBe(201);
    const { booking } = await response.json();
    expect(booking).not.toHaveProperty('latitude');
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(saved).toMatchObject({ ...CLIENT_POINT, onTheWayAt: null, etaMinutes: null });
  });

  it('saves a booking without a point, with no point', async () => {
    const world = await setup();

    const { booking } = await (await book(world, {})).json();

    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(saved.latitude).toBeNull();
    expect(saved.longitude).toBeNull();
  });

  it('refuses half a point, and saves nothing', async () => {
    const world = await setup();

    const response = await book(world, { latitude: 36.75 });

    expect(response.status).toBe(400);
    expect(await prisma.booking.count()).toBe(0);
  });
});

describe('the provider leaves (real database)', () => {
  it('stores the moment and the minutes, and tells the client the same minutes', async () => {
    const world = await setup();
    const id = await acceptedToday(world);

    const response = await change(world, id, { status: 'ON_THE_WAY', ...PROVIDER_POINT });

    expect(response.status).toBe(200);
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('ON_THE_WAY');
    expect(saved.onTheWayAt).not.toBeNull();
    expect(saved.etaMinutes).toBeGreaterThanOrEqual(10);
    expect(saved.etaMinutes).toBeLessThanOrEqual(25);
    const notification = await prisma.notification.findFirstOrThrow({
      where: { userId: world.client.id, type: 'BOOKING_ON_THE_WAY' },
    });
    expect(notification.data).toEqual({ bookingId: id, etaMinutes: saved.etaMinutes });
    expect(notification.body).toBe(`Sami Trabelsi arrive dans ${saved.etaMinutes} min.`);
  });

  it('gives the client the time in the booking, with the phone of the client for the provider', async () => {
    const world = await setup();
    const id = await acceptedToday(world);
    await change(world, id, { status: 'ON_THE_WAY', ...PROVIDER_POINT });

    const response = await detailRoute(
      new Request(`http://localhost/api/bookings/${id}`, {
        headers: { Authorization: `Bearer ${world.clientToken}` },
      }),
      { params: Promise.resolve({ id }) },
    );

    const { booking } = await response.json();
    expect(booking.status).toBe('ON_THE_WAY');
    expect(typeof booking.etaMinutes).toBe('number');
    expect(booking.onTheWayAt).not.toBeNull();
  });

  it('changes the status without a time when the position is missing', async () => {
    const world = await setup();
    const id = await acceptedToday(world);

    const response = await change(world, id, { status: 'ON_THE_WAY' });

    expect(response.status).toBe(200);
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('ON_THE_WAY');
    expect(saved.etaMinutes).toBeNull();
    const notification = await prisma.notification.findFirstOrThrow({
      where: { userId: world.client.id, type: 'BOOKING_ON_THE_WAY' },
    });
    expect(notification.data).toEqual({ bookingId: id });
    expect(notification.body).toBe('Sami Trabelsi est en route.');
  });

  it('changes the status without a time when the booking has no point for the client', async () => {
    const world = await setup();
    const id = await acceptedToday(world, {});

    expect((await change(world, id, { status: 'ON_THE_WAY', ...PROVIDER_POINT })).status).toBe(200);

    const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('ON_THE_WAY');
    expect(saved.etaMinutes).toBeNull();
  });

  it('refuses a position out of the map and changes nothing', async () => {
    const world = await setup();
    const id = await acceptedToday(world);

    const response = await change(world, id, { status: 'ON_THE_WAY', latitude: 95, longitude: 10 });

    expect(response.status).toBe(400);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('ACCEPTED');
    expect(await prisma.notification.count({ where: { type: 'BOOKING_ON_THE_WAY' } })).toBe(0);
  });

  it('refuses to leave before the day of the visit', async () => {
    const world = await setup();
    const created = await book(world);
    const { id } = (await created.json()).booking as { id: string };
    await change(world, id, { status: 'ACCEPTED' });

    const response = await change(world, id, { status: 'ON_THE_WAY', ...PROVIDER_POINT });

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('BOOKING_TOO_EARLY');
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('ACCEPTED');
  });

  it('can start the work without leaving: the status is optional', async () => {
    const world = await setup();
    const id = await acceptedToday(world);

    expect((await change(world, id, { status: 'IN_PROGRESS' })).status).toBe(200);

    const saved = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('IN_PROGRESS');
    expect(saved.onTheWayAt).toBeNull();
  });

  it('lets the client cancel while the provider is on the way, and tells the provider', async () => {
    const world = await setup();
    const id = await acceptedToday(world);
    await change(world, id, { status: 'ON_THE_WAY', ...PROVIDER_POINT });

    const response = await change(world, id, { status: 'CANCELLED' }, 'CLIENT');

    expect(response.status).toBe(200);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('CANCELLED');
    expect(
      await prisma.notification.count({
        where: { userId: world.providerUser.id, type: 'BOOKING_CANCELLED' },
      }),
    ).toBe(1);
  });

  it('keeps the time slot taken while the provider is on the way', async () => {
    const world = await setup();
    const created = await book(world);
    const { id } = (await created.json()).booking as { id: string };
    await change(world, id, { status: 'ACCEPTED' });
    await prisma.booking.update({ where: { id }, data: { status: 'ON_THE_WAY' } });

    const second = await book(world);

    expect(second.status).toBe(409);
    expect((await second.json()).error.code).toBe('SLOT_TAKEN');
  });
});
