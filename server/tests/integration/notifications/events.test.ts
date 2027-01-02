import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as createBookingRoute } from '@/app/api/bookings/route';
import { POST as reviewRoute } from '@/app/api/bookings/[id]/review/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The notifications of the booking events against the real test database (npm run test:integration),
// with the real route handlers, one after the other as the app uses them. The unit tests of
// tests/notifications/ and tests/bookings/ use a fake database; these check what really lands in the
// table, for whom.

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
    providerUser,
    profile,
    client,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

type World = Awaited<ReturnType<typeof setup>>;

// A bookable slot (lib/booking/slot.ts): 09:00 in Tunisia, `days` days from now.
function bookableSlot(days: number): string {
  const day = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString().slice(0, 10);
  return `${day}T08:00:00.000Z`;
}

let slot = 0;
async function book(world: World): Promise<string> {
  slot += 1;
  const response = await createBookingRoute(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${world.clientToken}` },
      body: JSON.stringify({
        providerId: world.profile.id,
        scheduledAt: bookableSlot(10 + slot),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      }),
    }),
  );
  expect(response.status).toBe(201);
  return (await response.json()).booking.id;
}

// A booking is always made in the future, and a job can only be started from the day of the visit:
// this is that day arriving.
async function dayOfVisit(bookingId: string) {
  await prisma.booking.update({ where: { id: bookingId }, data: { scheduledAt: new Date() } });
}

async function change(token: string, bookingId: string, status: string) {
  return statusRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

async function review(token: string, bookingId: string, rating: number) {
  return reviewRoute(
    new Request(`http://localhost/api/bookings/${bookingId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rating, comment: 'Travail rapide et propre.' }),
    }),
    { params: Promise.resolve({ id: bookingId }) },
  );
}

const notificationsOf = (userId: string) =>
  prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

describe('notifications of the booking events (real database)', () => {
  it('follows a booking from the request to the review, telling the right person each time', async () => {
    const world = await setup();

    const bookingId = await book(world);
    expect((await change(world.providerToken, bookingId, 'ACCEPTED')).status).toBe(200);
    await dayOfVisit(bookingId);
    expect((await change(world.providerToken, bookingId, 'IN_PROGRESS')).status).toBe(200);
    expect((await change(world.providerToken, bookingId, 'COMPLETED')).status).toBe(200);
    expect((await review(world.clientToken, bookingId, 5)).status).toBe(201);

    const forProvider = await notificationsOf(world.providerUser.id);
    expect(forProvider.map((item) => item.type)).toEqual(['BOOKING_REQUESTED', 'REVIEW_RECEIVED']);
    const forClient = await notificationsOf(world.client.id);
    expect(forClient.map((item) => item.type)).toEqual([
      'BOOKING_ACCEPTED',
      'BOOKING_STARTED',
      'BOOKING_COMPLETED',
    ]);
    for (const item of [...forProvider, ...forClient]) {
      // The ids, and what the app needs to write the text in its own language.
      expect(item.data).toMatchObject({ bookingId, key: `notifications.${item.type}` });
      expect(item.readAt).toBeNull();
      expect(item.title).not.toBe('');
      expect(item.body).not.toBe('');
    }
    expect(forClient[0].data).toMatchObject({
      params: { client: 'Leila K.', provider: 'Sami Trabelsi' },
    });
    expect(forProvider[1].data).toMatchObject({ params: { client: 'Leila K.', rating: 5 } });
    expect(forClient[0].body).toBe('Sami Trabelsi a accepté votre demande.');
    expect(forProvider[0].body).toBe('Leila K. vous a envoyé une demande de réservation.');
  });

  it('tells the provider when the client cancels, and the client when the provider declines', async () => {
    const world = await setup();
    const cancelled = await book(world);
    const declined = await book(world);

    expect((await change(world.clientToken, cancelled, 'CANCELLED')).status).toBe(200);
    expect((await change(world.providerToken, declined, 'DECLINED')).status).toBe(200);

    const forProvider = (await notificationsOf(world.providerUser.id)).map((item) => item.type);
    expect(forProvider).toEqual(['BOOKING_REQUESTED', 'BOOKING_REQUESTED', 'BOOKING_CANCELLED']);
    const forClient = (await notificationsOf(world.client.id)).map((item) => item.type);
    expect(forClient).toEqual(['BOOKING_DECLINED']);
  });

  it('creates nothing for a change that is refused', async () => {
    const world = await setup();
    const bookingId = await book(world);
    const before = await prisma.notification.count();

    // 409: a booking that waits can not be completed. 403: a client can not accept.
    expect((await change(world.providerToken, bookingId, 'COMPLETED')).status).toBe(409);
    expect((await change(world.clientToken, bookingId, 'ACCEPTED')).status).toBe(403);
    // A review of a booking that is not finished.
    expect((await review(world.clientToken, bookingId, 5)).status).toBe(409);

    expect(await prisma.notification.count()).toBe(before);
  });

  it('creates no second review notification for a second review of the same booking', async () => {
    const world = await setup();
    const bookingId = await book(world);
    await change(world.providerToken, bookingId, 'ACCEPTED');
    await dayOfVisit(bookingId);
    for (const status of ['IN_PROGRESS', 'COMPLETED']) {
      await change(world.providerToken, bookingId, status);
    }
    expect((await review(world.clientToken, bookingId, 4)).status).toBe(201);
    expect((await review(world.clientToken, bookingId, 1)).status).toBe(409);

    const reviews = (await notificationsOf(world.providerUser.id)).filter(
      (item) => item.type === 'REVIEW_RECEIVED',
    );
    expect(reviews).toHaveLength(1);
    expect(reviews[0].body).toBe('Leila K. a laissé un avis de 4/5.');
  });
});

describe('a request that nobody answered (real database)', () => {
  it('expires, refuses a late answer, tells the client once and frees the slot', async () => {
    const world = await setup();
    const bookingId = await book(world);
    const { scheduledAt } = await prisma.booking.update({
      where: { id: bookingId },
      data: { createdAt: new Date(Date.now() - 25 * 3600 * 1000) },
    });

    const late = await change(world.providerToken, bookingId, 'ACCEPTED');
    expect(late.status).toBe(409);
    expect((await late.json()).error.code).toBe('REQUEST_EXPIRED');
    await change(world.providerToken, bookingId, 'DECLINED');

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(booking.status).toBe('EXPIRED');
    const forClient = await notificationsOf(world.client.id);
    expect(forClient.map((item) => item.type)).toEqual(['BOOKING_EXPIRED']);

    const again = await createBookingRoute(
      new Request('http://localhost/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${world.clientToken}`,
        },
        body: JSON.stringify({
          providerId: world.profile.id,
          scheduledAt: scheduledAt.toISOString(),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        }),
      }),
    );
    expect(again.status).toBe(201);
  });
});
