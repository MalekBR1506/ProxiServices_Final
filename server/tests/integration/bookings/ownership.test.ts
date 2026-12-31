import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { BookingStatus } from '@/app/generated/prisma/client';
import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// Who may see and change a booking (docs/bookings.md, rule 3): only its client and its provider.
// Two clients and two providers in the real test database (npm run test:integration), so the real
// ownership filter is what keeps the others out. The routes with a fake database are in
// tests/bookings/detail-route.test.ts and status-route.test.ts.

beforeEach(resetDb);
// The last test leaves nothing behind either.
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function createProvider(name: string) {
  const { user } = await createUser({ role: 'PROVIDER', name });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  return { profile, token: await signToken({ userId: user.id, role: 'PROVIDER' }) };
}

async function createClient(name: string) {
  const { user } = await createUser({ name });
  return { user, token: await signToken({ userId: user.id, role: 'CLIENT' }) };
}

async function setup() {
  const client = await createClient('Leila Karoui');
  const otherClient = await createClient('Amine Gharbi');
  const provider = await createProvider('Sami Trabelsi');
  const otherProvider = await createProvider('Nadia Ben Ali');
  return { client, otherClient, provider, otherProvider };
}

type World = Awaited<ReturnType<typeof setup>>;

// A booking of `client` with `provider`, its visit now so that the job can be started.
function createBooking(world: World, status: BookingStatus) {
  return prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId: world.client.user.id,
      providerId: world.provider.profile.id,
      scheduledAt: new Date(),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
}

const headers = (token: string) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

const read = (token: string, id: string) =>
  detailRoute(new Request(`http://localhost/api/bookings/${id}`, { headers: headers(token) }), {
    params: Promise.resolve({ id }),
  });

const change = (token: string, id: string, status: BookingStatus) =>
  statusRoute(
    new Request(`http://localhost/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers: headers(token),
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id }) },
  );

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Booking not found.' } };
const OUTSIDERS = ['otherClient', 'otherProvider'] as const;

// The booking is exactly as it was, and nobody was told anything.
async function expectUntouched(before: { id: string }) {
  expect(await prisma.booking.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
  expect(await prisma.notification.count()).toBe(0);
}

describe('GET /api/bookings/[id]: only the two parties (real database)', () => {
  it.each(['client', 'provider'] as const)('gives the booking to its %s', async (who) => {
    const world = await setup();
    const { id } = await createBooking(world, 'PENDING');

    const response = await read(world[who].token, id);

    expect(response.status).toBe(200);
    expect((await response.json()).booking.id).toBe(id);
  });

  it.each(OUTSIDERS)('gives %s the same 404 as for an unknown booking', async (who) => {
    const world = await setup();
    const { id } = await createBooking(world, 'PENDING');

    for (const asked of [id, 'no-such-booking']) {
      const response = await read(world[who].token, asked);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(NOT_FOUND);
    }
  });
});

describe('PATCH /api/bookings/[id]/status: only the two parties (real database)', () => {
  // Each change is one its owner could make right now: only the caller is wrong.
  it.each([
    ['otherClient', 'PENDING', 'CANCELLED'],
    ['otherClient', 'ACCEPTED', 'CANCELLED'],
    ['otherProvider', 'PENDING', 'ACCEPTED'],
    ['otherProvider', 'PENDING', 'DECLINED'],
    ['otherProvider', 'ACCEPTED', 'IN_PROGRESS'],
    ['otherProvider', 'IN_PROGRESS', 'COMPLETED'],
  ] as const)('404 for %s on a %s booking asking for %s', async (who, from, to) => {
    const world = await setup();
    const before = await createBooking(world, from);

    const response = await change(world[who].token, before.id, to);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    await expectUntouched(before);
  });

  // The owner would get 409 here. An outsider must not learn the status of the booking from it.
  it.each([
    ['otherClient', 'CANCELLED'],
    ['otherProvider', 'ACCEPTED'],
  ] as const)('404, not 409, for %s on a finished booking asking for %s', async (who, to) => {
    const world = await setup();
    const before = await createBooking(world, 'COMPLETED');

    const response = await change(world[who].token, before.id, to);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    await expectUntouched(before);
  });
});

describe('the booking routes without a token (real database)', () => {
  const request = (path: string, method: string, body?: object) =>
    new Request(`http://localhost/api/bookings${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it.each([
    ['list', () => listRoute(request('', 'GET'))],
    ['detail', (id: string) => detailRoute(request(`/${id}`, 'GET'), params(id))],
    [
      'status',
      (id: string) =>
        statusRoute(request(`/${id}/status`, 'PATCH', { status: 'ACCEPTED' }), params(id)),
    ],
    ['create', () => createRoute(request('', 'POST', {}))],
  ] as const)('401 on %s, nothing changes', async (_route, call) => {
    const world = await setup();
    const before = await createBooking(world, 'PENDING');

    const response = await call(before.id);

    expect(response.status).toBe(401);
    expect(await prisma.booking.count()).toBe(1);
    await expectUntouched(before);
  });
});

describe('the booking routes for an admin (real database)', () => {
  it('refuses to give one booking or the list to an admin: 403', async () => {
    const world = await setup();
    const { id } = await createBooking(world, 'PENDING');
    const { user } = await createUser({ role: 'ADMIN' });
    const token = await signToken({ userId: user.id, role: 'ADMIN' });

    const list = await listRoute(
      new Request('http://localhost/api/bookings', { headers: headers(token) }),
    );

    expect((await read(token, id)).status).toBe(403);
    expect(list.status).toBe(403);
  });
});

describe('GET /api/bookings: only your own bookings (real database)', () => {
  it('lists a booking for its client and its provider, and for nobody else', async () => {
    const world = await setup();
    const { id } = await createBooking(world, 'PENDING');

    const listed = async (token: string) => {
      const response = await listRoute(
        new Request('http://localhost/api/bookings', { headers: headers(token) }),
      );
      expect(response.status).toBe(200);
      return (await response.json()).items.map((item: { id: string }) => item.id);
    };

    expect(await listed(world.client.token)).toEqual([id]);
    expect(await listed(world.provider.token)).toEqual([id]);
    expect(await listed(world.otherClient.token)).toEqual([]);
    expect(await listed(world.otherProvider.token)).toEqual([]);
  });
});
