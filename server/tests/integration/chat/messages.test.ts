import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { POST as typingRoute } from '@/app/api/bookings/[id]/typing/route';
import { signToken } from '@/lib/auth/session';
import { resetTyping } from '@/lib/chat/typing';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The chat of a booking against the real test database (npm run test:integration): the real
// ownership filter, order, `after` cursor, long text and row lock of MariaDB.

beforeEach(async () => {
  resetTyping();
  await resetDb();
});
afterAll(disconnectDb);

async function world(status: 'ACCEPTED' | 'CANCELLED' = 'ACCEPTED') {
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
  const { user: outsider } = await createUser({ name: 'Amine Gharbi' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
  return {
    booking,
    client,
    providerUser,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    outsiderToken: await signToken({ userId: outsider.id, role: 'CLIENT' }),
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });

function request(token: string, bookingId: string, query = '', text?: string) {
  return new Request(`http://localhost/api/bookings/${bookingId}/messages${query}`, {
    method: text === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: text === undefined ? undefined : JSON.stringify({ text }),
  });
}

async function send(token: string, bookingId: string, text: string) {
  return POST(request(token, bookingId, '', text), context(bookingId));
}

async function read(token: string, bookingId: string, query = '') {
  return GET(request(token, bookingId, query), context(bookingId));
}

describe('booking messages (real database)', () => {
  it('lets the two parties talk, and only them', async () => {
    const { booking, client, providerUser, clientToken, providerToken, outsiderToken } =
      await world();
    const long = 'é'.repeat(2000);
    const first = await (await send(clientToken, booking.id, long)).json();
    expect(first.message.text).toBe(long);
    expect((await send(providerToken, booking.id, 'سلام, j’arrive 🙂')).status).toBe(201);

    const all = await (await read(providerToken, booking.id)).json();
    expect(all.items.map((item: { senderId: string }) => item.senderId)).toEqual([
      client.id,
      providerUser.id,
    ]);
    expect(all.items[1].text).toBe('سلام, j’arrive 🙂');

    const newer = await (await read(clientToken, booking.id, `?after=${first.message.id}`)).json();
    expect(newer.items).toHaveLength(1);

    expect((await read(outsiderToken, booking.id)).status).toBe(404);
    expect((await send(outsiderToken, booking.id, 'intrus')).status).toBe(404);
    expect(await prisma.bookingMessage.count()).toBe(2);
  });

  it('tells the sender which of their messages was read last, and when', async () => {
    const { booking, clientToken, providerToken } = await world();
    const first = (await (await send(clientToken, booking.id, 'Bonjour')).json()).message;
    const second = (await (await send(clientToken, booking.id, 'Vous êtes là ?')).json()).message;
    const open = (token: string) => markRead(request(token, booking.id), context(booking.id));
    const lastSeen = async (token: string, query = '') =>
      (await (await read(token, booking.id, query)).json()).lastSeen;

    // Opening your own chat does not make your messages seen.
    await open(clientToken);
    expect(await lastSeen(clientToken)).toBeNull();

    await open(providerToken);

    const saved = await prisma.bookingMessage.findUniqueOrThrow({ where: { id: second.id } });
    const seen = { id: second.id, readAt: saved.readAt?.toISOString() };
    expect(await lastSeen(clientToken)).toEqual(seen);
    // Also when the app asks only for what is newer than a message it has.
    expect(await lastSeen(clientToken, `?after=${first.id}`)).toEqual(seen);
    // The provider wrote nothing.
    expect(await lastSeen(providerToken)).toBeNull();

    await send(clientToken, booking.id, 'Merci');
    expect(await lastSeen(clientToken)).toEqual(seen);
  });

  it('says that the other party is typing, until they send their message', async () => {
    const { booking, clientToken, providerToken, outsiderToken } = await world();
    const ping = (token: string) => typingRoute(request(token, booking.id), context(booking.id));
    const typing = async (token: string) => (await (await read(token, booking.id)).json()).typing;

    expect((await ping(providerToken)).status).toBe(200);

    expect(await typing(clientToken)).toBe(true);
    // Nobody sees their own typing.
    expect(await typing(providerToken)).toBe(false);
    expect((await ping(outsiderToken)).status).toBe(404);

    await send(providerToken, booking.id, 'J’arrive');
    expect(await typing(clientToken)).toBe(false);
  });

  it('takes no typing signal once the booking is cancelled', async () => {
    const { booking, clientToken, providerToken } = await world('CANCELLED');

    const response = await typingRoute(request(providerToken, booking.id), context(booking.id));

    expect(response.status).toBe(409);
    expect((await (await read(clientToken, booking.id)).json()).typing).toBe(false);
  });

  it('refuses a message once the booking is cancelled', async () => {
    const { booking, clientToken } = await world('CANCELLED');
    const response = await send(clientToken, booking.id, 'Bonjour');
    expect(response.status).toBe(409);
    expect((await (await read(clientToken, booking.id)).json()).canSend).toBe(false);
    expect(await prisma.bookingMessage.count()).toBe(0);
  });

  it('saves a reply with its quote, only for a message of the same booking', async () => {
    const { booking, providerUser, clientToken, providerToken } = await world();
    const reply = (token: string, replyToId: string) =>
      POST(
        new Request(`http://localhost/api/bookings/${booking.id}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Oui', replyToId }),
        }),
        context(booking.id),
      );
    const question = await (await send(providerToken, booking.id, 'x'.repeat(300))).json();

    const answer = await reply(clientToken, question.message.id);

    expect(answer.status).toBe(201);
    const quote = {
      id: question.message.id,
      senderId: providerUser.id,
      text: 'x'.repeat(120),
    };
    expect((await answer.json()).message.replyTo).toEqual(quote);
    const items = (await (await read(providerToken, booking.id)).json()).items;
    expect(items.map((item: { replyTo: unknown }) => item.replyTo)).toEqual([null, quote]);

    const other = await prisma.booking.create({
      data: {
        clientId: booking.clientId,
        providerId: booking.providerId,
        scheduledAt: new Date('2027-01-06T09:00:00.000Z'),
        address: booking.address,
        description: booking.description,
        status: 'ACCEPTED',
      },
    });
    const elsewhere = await prisma.bookingMessage.create({
      data: { bookingId: other.id, senderId: providerUser.id, text: 'Secret' },
    });

    const refused = await reply(clientToken, elsewhere.id);

    expect(refused.status).toBe(400);
    expect((await refused.json()).error.fields.replyToId).toBeDefined();
    expect(await prisma.bookingMessage.count({ where: { bookingId: booking.id } })).toBe(2);
  });
});
