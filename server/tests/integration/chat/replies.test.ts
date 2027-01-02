import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as list, POST as send } from '@/app/api/bookings/[id]/messages/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Replying to a message against the real test database: the quote, its limits and what happens to it.

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function world(status: 'ACCEPTED' | 'CANCELLED' = 'ACCEPTED') {
  const { user: providerUser } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser();
  const { id: booking } = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status,
    },
  });
  const original = await prisma.bookingMessage.create({
    data: { bookingId: booking, senderId: providerUser.id, text: 'Je passe à 9 h.' },
  });
  return {
    booking,
    original,
    client,
    providerUser,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const call = (token: string, method: string, body?: unknown) =>
  new Request('http://localhost/api', {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const reply = (token: string, booking: string, replyToId: unknown) =>
  send(call(token, 'POST', { text: 'D’accord', replyToId }), context(booking));
const messages = async (token: string, booking: string) =>
  (await (await list(call(token, 'GET'), context(booking))).json()).items as {
    text: string;
    replyTo: { id: string; senderId: string; text: string } | null;
  }[];

describe('replying to a message (real database)', () => {
  it('shows the quote to both parties, and lets a person answer their own message', async () => {
    const { booking, original, client, providerUser, clientToken, providerToken } = await world();

    const answer = await reply(clientToken, booking, original.id);
    const own = await send(
      call(clientToken, 'POST', {
        text: 'Pardon, 9 h 30 ?',
        replyToId: (await answer.json()).message.id,
      }),
      context(booking),
    );

    expect(answer.status).toBe(201);
    expect(own.status).toBe(201);
    for (const token of [clientToken, providerToken]) {
      const items = await messages(token, booking);
      expect(items[1].replyTo).toEqual({
        id: original.id,
        senderId: providerUser.id,
        text: 'Je passe à 9 h.',
      });
      expect(items[2].replyTo).toMatchObject({ senderId: client.id, text: 'D’accord' });
    }
  });

  it.each([
    ['an empty id', ''],
    ['an id that is too long', 'x'.repeat(65)],
    ['a number', 12],
    ['an unknown message', 'unknown'],
  ])('refuses %s with 400 and saves nothing', async (_case, replyToId) => {
    const { booking, clientToken } = await world();

    const response = await reply(clientToken, booking, replyToId);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.bookingMessage.count()).toBe(1);
  });

  it('is refused like any message once the chat is closed', async () => {
    const { booking, original, clientToken } = await world('CANCELLED');

    const response = await reply(clientToken, booking, original.id);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('CHAT_CLOSED');
  });

  it('keeps the answer, without its quote, when the original is removed from the database', async () => {
    const { booking, original, clientToken } = await world();
    await reply(clientToken, booking, original.id);

    await prisma.bookingMessage.delete({ where: { id: original.id } });

    const items = await messages(clientToken, booking);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ text: 'D’accord', replyTo: null });
  });
});
