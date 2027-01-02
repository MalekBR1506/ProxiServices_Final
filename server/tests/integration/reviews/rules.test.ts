import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { BookingStatus, Role } from '@/app/generated/prisma/client';
import { POST as reviewRoute } from '@/app/api/bookings/[id]/review/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// Who can review a booking, when, how often and with which rating (docs/bookings.md, rule 7, and
// docs/api-contract.md, "Review a booking"), against the real test database (npm run
// test:integration). The rating numbers are checked in create.test.ts, and the route with a fake
// database in tests/reviews/create-route.test.ts.

beforeEach(resetDb);
// The last test leaves nothing behind either.
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function createPerson(role: Role, name: string) {
  const { user } = await createUser({ role, name });
  return { user, token: await signToken({ userId: user.id, role }) };
}

async function createProvider(name: string) {
  const person = await createPerson('PROVIDER', name);
  const profile = await prisma.providerProfile.create({
    data: {
      userId: person.user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  return { ...person, profile };
}

// A booking of `client` with `provider`, COMPLETED unless another status is asked for.
async function setup(status: BookingStatus = 'COMPLETED') {
  const client = await createPerson('CLIENT', 'Leila Karoui');
  const provider = await createProvider('Sami Trabelsi');
  const booking = await prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId: client.user.id,
      providerId: provider.profile.id,
      scheduledAt: new Date('2026-12-01T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
  return { client, provider, bookingId: booking.id };
}

type World = Awaited<ReturnType<typeof setup>>;

function review(token: string | null, bookingId: string, body: Record<string, unknown>) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return reviewRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/review`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

const GOOD = { rating: 5, comment: 'Travail rapide et propre.' };

// No review was saved, the rating of the provider did not move and nobody was told.
async function expectNothingWritten(world: World) {
  expect(await prisma.review.count()).toBe(0);
  expect(await prisma.notification.count()).toBe(0);
  const { ratingAvg, ratingCount } = await prisma.providerProfile.findUniqueOrThrow({
    where: { id: world.provider.profile.id },
  });
  expect({ ratingAvg, ratingCount }).toEqual({ ratingAvg: 0, ratingCount: 0 });
}

describe('only the client of the booking can review it (real database)', () => {
  it('answers 404 to another client', async () => {
    const world = await setup();
    const other = await createPerson('CLIENT', 'Amine Gharbi');

    const response = await review(other.token, world.bookingId, GOOD);

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    await expectNothingWritten(world);
  });

  it.each(['its provider', 'another provider', 'an admin'] as const)(
    'answers 403 to %s',
    async (who) => {
      const world = await setup();
      const token = {
        'its provider': async () => world.provider.token,
        'another provider': async () => (await createProvider('Nadia Ben Ali')).token,
        'an admin': async () => (await createPerson('ADMIN', 'Admin')).token,
      };

      const response = await review(await token[who](), world.bookingId, GOOD);

      expect(response.status).toBe(403);
      await expectNothingWritten(world);
    },
  );

  it('answers 401 without a token', async () => {
    const world = await setup();

    expect((await review(null, world.bookingId, GOOD)).status).toBe(401);
    await expectNothingWritten(world);
  });
});

describe('only a completed booking can be reviewed (real database)', () => {
  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'DECLINED', 'CANCELLED'] as const)(
    'answers 409 BOOKING_NOT_COMPLETED for a %s booking',
    async (status) => {
      const world = await setup(status);

      const response = await review(world.client.token, world.bookingId, GOOD);

      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('BOOKING_NOT_COMPLETED');
      await expectNothingWritten(world);
    },
  );
});

describe('a booking is reviewed once (real database)', () => {
  it('answers 409 REVIEW_ALREADY_EXISTS the second time, and keeps the first review', async () => {
    const world = await setup();
    expect((await review(world.client.token, world.bookingId, GOOD)).status).toBe(201);
    const first = await prisma.review.findMany();

    const second = await review(world.client.token, world.bookingId, {
      rating: 1,
      comment: 'Finalement non.',
    });

    expect(second.status).toBe(409);
    expect((await second.json()).error.code).toBe('REVIEW_ALREADY_EXISTS');
    expect(await prisma.review.findMany()).toEqual(first);
    expect(await prisma.notification.count()).toBe(1);
  });
});

describe('the rating is a whole number from 1 to 5 (real database)', () => {
  it.each([1, 2, 3, 4, 5])('saves a rating of %i', async (rating) => {
    const world = await setup();

    const response = await review(world.client.token, world.bookingId, { ...GOOD, rating });

    expect(response.status).toBe(201);
    expect((await prisma.review.findFirstOrThrow()).rating).toBe(rating);
  });

  it.each([
    ['0', 0],
    ['6', 6],
    ['-1', -1],
    ['2.5', 2.5],
    ['the text "5"', '5'],
    ['null', null],
    ['no rating at all', undefined],
  ])('answers 400 for %s', async (_label, rating) => {
    const world = await setup();

    const response = await review(world.client.token, world.bookingId, { ...GOOD, rating });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.rating).toBeDefined();
    await expectNothingWritten(world);
  });
});
