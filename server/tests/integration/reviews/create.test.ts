import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as reviewRoute } from '@/app/api/bookings/[id]/review/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// The rating of a provider after reviews, against the real test database (npm run test:integration).
// The unit tests of tests/reviews/ use a fake database; this one checks what a fake can not: that the
// real database, with real transactions, keeps ratingAvg and ratingCount equal to the reviews even
// when several reviews of the same provider arrive at the same moment.

beforeEach(resetDb);
afterAll(disconnectDb);

async function createProvider() {
  const { user } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  return prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
}

async function createCompletedBooking(clientId: string, providerId: string) {
  return prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId,
      providerId,
      scheduledAt: new Date('2026-12-01T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status: 'COMPLETED',
      completedAt: new Date('2026-12-01T11:00:00.000Z'),
    },
  });
}

async function review(clientId: string, bookingId: string, rating: number) {
  const token = await signToken({ userId: clientId, role: 'CLIENT' });
  return reviewRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rating, comment: 'Travail rapide et propre.' }),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

// What the numbers must be, computed from the reviews in the database.
async function expectedRating(providerId: string) {
  const rows = await prisma.review.findMany({ where: { providerId }, select: { rating: true } });
  const sum = rows.reduce((total, row) => total + row.rating, 0);
  return {
    ratingAvg: rows.length ? Math.round((sum / rows.length) * 100) / 100 : 0,
    ratingCount: rows.length,
  };
}

const stored = (providerId: string) =>
  prisma.providerProfile.findUniqueOrThrow({
    where: { id: providerId },
    select: { ratingAvg: true, ratingCount: true },
  });

describe('reviews and the rating of the provider (real database)', () => {
  it('starts at 0 and counts each review one after the other', async () => {
    const provider = await createProvider();
    const { user: client } = await createUser();
    const first = await createCompletedBooking(client.id, provider.id);
    const second = await createCompletedBooking(client.id, provider.id);
    const third = await createCompletedBooking(client.id, provider.id);
    expect(await stored(provider.id)).toEqual({ ratingAvg: 0, ratingCount: 0 });

    expect((await review(client.id, first.id, 5)).status).toBe(201);
    expect(await stored(provider.id)).toEqual({ ratingAvg: 5, ratingCount: 1 });
    expect((await review(client.id, second.id, 5)).status).toBe(201);
    expect((await review(client.id, third.id, 4)).status).toBe(201);
    expect(await stored(provider.id)).toEqual({ ratingAvg: 4.67, ratingCount: 3 });
  });

  it('does not count a review that was refused', async () => {
    const provider = await createProvider();
    const { user: client } = await createUser();
    const booking = await createCompletedBooking(client.id, provider.id);
    expect((await review(client.id, booking.id, 4)).status).toBe(201);

    expect((await review(client.id, booking.id, 1)).status).toBe(409);

    expect(await stored(provider.id)).toEqual({ ratingAvg: 4, ratingCount: 1 });
    expect(await prisma.review.count()).toBe(1);
  });

  it('keeps the numbers right when many reviews of the same provider arrive at the same moment', async () => {
    const provider = await createProvider();
    const { user: client } = await createUser();
    const ratings = [5, 4, 3, 5, 2, 4, 5, 1];
    const bookings = await Promise.all(
      ratings.map(() => createCompletedBooking(client.id, provider.id)),
    );

    const answers = await Promise.all(
      bookings.map((booking, index) => review(client.id, booking.id, ratings[index])),
    );

    expect(answers.map((answer) => answer.status)).toEqual(ratings.map(() => 201));
    expect(await prisma.review.count()).toBe(ratings.length);
    expect(await stored(provider.id)).toEqual(await expectedRating(provider.id));
    expect((await stored(provider.id)).ratingCount).toBe(ratings.length);
  });

  it('answers 409 for exactly one of two reviews of the same booking sent at the same moment', async () => {
    const provider = await createProvider();
    const { user: client } = await createUser();
    const booking = await createCompletedBooking(client.id, provider.id);

    const answers = await Promise.all([
      review(client.id, booking.id, 5),
      review(client.id, booking.id, 1),
      review(client.id, booking.id, 3),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.review.count()).toBe(1);
    expect(await stored(provider.id)).toEqual(await expectedRating(provider.id));
    expect((await stored(provider.id)).ratingCount).toBe(1);
  });
});
