import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { BookingStatus } from '@/app/generated/prisma/client';
import { POST as createBookingRoute } from '@/app/api/bookings/route';
import { PATCH as estimateRoute } from '@/app/api/bookings/[id]/estimate/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Every change of status (docs/bookings.md, "Who can do each change"), allowed and forbidden, through
// the PATCH route with a real token, against the real test database (npm run test:integration). The
// rules alone are in tests/bookings/transitions.test.ts, and the route with a fake database in
// tests/bookings/status-route.test.ts and cancel.test.ts; these check what is really written.

beforeEach(resetDb);
// The last test leaves nothing behind either.
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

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
      // A job is completed with its final price (M22): 85 DT. Ignored by the other changes.
      body: JSON.stringify(
        status === 'COMPLETED'
          ? { status, finalPriceMillimes: 85_000 }
          : status === 'ACCEPTED'
            ? { status, estimate: { minMillimes: 80_000, maxMillimes: 100_000 } }
            : { status },
      ),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

// The client confirms the estimated price that came with ACCEPTED (M35), so the job can start.
function confirmEstimate(world: World, bookingId: string) {
  return estimateRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/estimate`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${world.tokens.CLIENT}`,
      },
      body: JSON.stringify({ decision: 'CONFIRMED' }),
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
    expect((await confirmEstimate(world, id)).status).toBe(200);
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

// The expected answers are written out here, not read from lib/booking/transitions.ts: a mistake in the
// rules must make a test fail.
const STATUSES = [
  'PENDING',
  'ACCEPTED',
  'IN_PROGRESS',
  'DECLINED',
  'CANCELLED',
  'COMPLETED',
] as const;
const REQUESTABLE = ['ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
const ALLOWED = [
  'PENDING>ACCEPTED>PROVIDER',
  'PENDING>DECLINED>PROVIDER',
  'PENDING>CANCELLED>CLIENT',
  'ACCEPTED>IN_PROGRESS>PROVIDER',
  'ACCEPTED>CANCELLED>CLIENT',
  'IN_PROGRESS>COMPLETED>PROVIDER',
];
// What a role may ask for at all. Anything else is 403, whatever the booking is.
const MAY_ASK: Record<Role, readonly string[]> = {
  CLIENT: ['CANCELLED'],
  PROVIDER: ['ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED'],
};

const FORBIDDEN = STATUSES.flatMap((from) =>
  REQUESTABLE.flatMap((to) =>
    (['CLIENT', 'PROVIDER'] as const)
      .filter((role) => !ALLOWED.includes(`${from}>${to}>${role}`))
      .map((role) => [from, to, role, MAY_ASK[role].includes(to) ? 409 : 403] as const),
  ),
);

// The booking is exactly as it was, and nobody was told anything.
async function expectUntouched(before: { id: string }) {
  expect(await prisma.booking.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
  expect(await prisma.notification.count()).toBe(0);
}

describe('PATCH /api/bookings/[id]/status: every forbidden change (real database)', () => {
  it('has 54 of them: every status, target and role, without the 6 allowed ones', () => {
    expect(FORBIDDEN).toHaveLength(6 * 5 * 2 - 6);
  });

  it.each(FORBIDDEN)('%s to %s by the %s: %i, nothing changes', async (from, to, role, code) => {
    const world = await setup();
    const before = await createBooking(world, from);

    const response = await change(world, role, before.id, to);

    expect(response.status).toBe(code);
    const { error } = await response.json();
    if (code === 409) expect(error).toMatchObject({ code: 'INVALID_TRANSITION', from, to });
    else expect(error.code).toBe('FORBIDDEN');
    await expectUntouched(before);
  });

  it.each(REQUESTABLE)('refuses %s from an admin with 403', async (to) => {
    const world = await setup();
    const before = await createBooking(world, 'PENDING');
    const { user: admin } = await createUser({ role: 'ADMIN' });
    const token = await signToken({ userId: admin.id, role: 'ADMIN' });

    const response = await change(
      { ...world, tokens: { ...world.tokens, CLIENT: token } },
      'CLIENT',
      before.id,
      to,
    );

    expect(response.status).toBe(403);
    await expectUntouched(before);
  });

  it.each(['CLIENT', 'PROVIDER'] as const)(
    'never goes back to PENDING: 400 for the %s',
    async (role) => {
      const world = await setup();
      const before = await createBooking(world, 'ACCEPTED');

      const response = await change(world, role, before.id, 'PENDING');

      expect(response.status).toBe(400);
      await expectUntouched(before);
    },
  );
});

describe('PATCH /api/bookings/[id]/status: a refused request (real database)', () => {
  it.each([
    ['an unknown status', '{"status":"FOO"}'],
    ['no status', '{}'],
    ['an empty body', ''],
  ])('400 for %s, nothing changes', async (_case, body) => {
    const world = await setup();
    const before = await createBooking(world, 'PENDING');

    const response = await statusRoute(
      new Request(`http://localhost/api/bookings/${before.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${world.tokens.PROVIDER}`,
        },
        body,
      }),
      { params: Promise.resolve({ id: before.id }) },
    );

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    await expectUntouched(before);
  });

  it.each([
    ['CLIENT', 'CANCELLED'],
    ['PROVIDER', 'ACCEPTED'],
  ] as const)('404 for the %s on an unknown booking', async (role, to) => {
    const world = await setup();

    const response = await change(world, role, 'no-such-booking', to);

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(await prisma.notification.count()).toBe(0);
  });
});

describe('a cancelled booking (real database)', () => {
  it('frees its time slot: the same time can be booked again', async () => {
    const world = await setup();
    // A slot the route accepts whenever the test runs: 10:00 in Tunisia (09:00 UTC), in 10 days.
    const day = new Date(Date.now() + 10 * DAY).toISOString().slice(0, 10);
    const scheduledAt = `${day}T09:00:00.000Z`;
    const book = () =>
      createBookingRoute(
        new Request('http://localhost/api/bookings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${world.tokens.CLIENT}`,
          },
          body: JSON.stringify({
            providerId: world.profile.id,
            scheduledAt,
            address: 'Rue de la République, Ben Arous',
            description: 'Fuite chauffe-eau. Vanne déjà fermée.',
          }),
        }),
      );

    const first = await book();
    expect(first.status).toBe(201);
    const taken = await book();
    expect(taken.status).toBe(409);
    expect((await taken.json()).error.code).toBe('SLOT_TAKEN');

    const { id } = (await first.json()).booking;
    expect((await change(world, 'CLIENT', id, 'CANCELLED')).status).toBe(200);

    expect((await book()).status).toBe(201);
  });
});
