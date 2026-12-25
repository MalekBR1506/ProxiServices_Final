import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { POST as typingRoute } from '@/app/api/bookings/[id]/typing/route';
import { signToken } from '@/lib/auth/session';
import { resetTyping } from '@/lib/chat/typing';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Read receipts ("Vu") against the real test database, through the real routes: who learns that a
// message was read, when, and who can not change it.

beforeEach(async () => {
  resetTyping();
  await resetDb();
});
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function world() {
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
  const book = (scheduledAt: string) =>
    prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: profile.id,
        scheduledAt: new Date(scheduledAt),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        status: 'ACCEPTED',
      },
    });
  return {
    booking: await book('2027-01-05T09:00:00.000Z'),
    otherBooking: await book('2027-01-06T09:00:00.000Z'),
    client: await signToken({ userId: client.id, role: 'CLIENT' }),
    provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });

function request(token: string | null, path: string, method: string, body?: object) {
  return new Request(`http://localhost/api/bookings/${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
}

async function send(token: string, bookingId: string, text: string): Promise<string> {
  const response = await POST(
    request(token, `${bookingId}/messages`, 'POST', { text }),
    context(bookingId),
  );
  expect(response.status).toBe(201);
  return (await response.json()).message.id;
}

// What the chat asks for: it gives `lastSeen` and does not mark anything.
const lastSeen = async (token: string, bookingId: string) =>
  (await (await GET(request(token, `${bookingId}/messages`, 'GET'), context(bookingId))).json())
    .lastSeen;

// What the app does when the chat is on the screen.
const open = (token: string | null, bookingId: string) =>
  markRead(request(token, `${bookingId}/messages/read`, 'POST'), context(bookingId));

describe('read receipts (real database)', () => {
  it.each([
    ['client', 'provider'],
    ['provider', 'client'],
  ] as const)('tells the %s when the %s has read the message', async (writer, reader) => {
    const w = await world();
    const id = await send(w[writer], w.booking.id, 'Bonjour');

    expect((await open(w[reader], w.booking.id)).status).toBe(200);

    expect(await lastSeen(w[writer], w.booking.id)).toMatchObject({ id });
  });

  it('does not count loading the messages as reading them', async () => {
    const w = await world();
    await send(w.client, w.booking.id, 'Bonjour');

    await lastSeen(w.provider, w.booking.id);

    expect(await lastSeen(w.client, w.booking.id)).toBeNull();
    expect(await prisma.bookingMessage.count({ where: { readAt: null } })).toBe(1);
  });

  it('keeps the time of the first reading', async () => {
    const w = await world();
    await send(w.client, w.booking.id, 'Bonjour');
    await open(w.provider, w.booking.id);
    const first = await lastSeen(w.client, w.booking.id);

    await new Promise((resolve) => setTimeout(resolve, 20));
    await open(w.provider, w.booking.id);

    expect(await lastSeen(w.client, w.booking.id)).toEqual(first);
  });

  it('moves to the newer message only once that one is read', async () => {
    const w = await world();
    const first = await send(w.client, w.booking.id, 'Bonjour');
    await open(w.provider, w.booking.id);
    const second = await send(w.client, w.booking.id, 'Vous êtes là ?');

    expect(await lastSeen(w.client, w.booking.id)).toMatchObject({ id: first });
    await open(w.provider, w.booking.id);

    expect(await lastSeen(w.client, w.booking.id)).toMatchObject({ id: second });
  });

  it('says nothing about another booking of the same two people', async () => {
    const w = await world();
    await send(w.client, w.booking.id, 'Bonjour');
    await send(w.client, w.otherBooking.id, 'Pour demain');

    await open(w.provider, w.booking.id);

    expect(await lastSeen(w.client, w.otherBooking.id)).toBeNull();
  });
});

describe('who can not mark as read or signal typing (real database)', () => {
  it('refuses a visitor without a token and an admin, and changes nothing', async () => {
    const w = await world();
    await send(w.client, w.booking.id, 'Bonjour');
    const { user } = await createUser({ role: 'ADMIN' });
    const admin = await signToken({ userId: user.id, role: 'ADMIN' });
    const typing = (token: string | null) =>
      typingRoute(request(token, `${w.booking.id}/typing`, 'POST'), context(w.booking.id));

    for (const [token, status] of [
      [null, 401],
      [admin, 403],
    ] as const) {
      expect((await open(token, w.booking.id)).status).toBe(status);
      expect((await typing(token)).status).toBe(status);
    }

    expect(await lastSeen(w.client, w.booking.id)).toBeNull();
    const answer = await GET(
      request(w.client, `${w.booking.id}/messages`, 'GET'),
      context(w.booking.id),
    );
    expect((await answer.json()).typing).toBe(false);
  });
});
