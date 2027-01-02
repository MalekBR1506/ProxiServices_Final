import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { DELETE } from '@/app/api/bookings/[id]/messages/[messageId]/route';
import { GET as list, POST as send } from '@/app/api/bookings/[id]/messages/route';
import { GET as conversations } from '@/app/api/messages/conversations/route';
import { GET as unread } from '@/app/api/messages/unread/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// "Delete for me" against the real test database: the other person keeps the message.

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function world() {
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
  const { user: outsider } = await createUser();
  const { id } = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status: 'ACCEPTED',
    },
  });
  return {
    booking: id,
    client: await signToken({ userId: client.id, role: 'CLIENT' }),
    provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    outsider: await signToken({ userId: outsider.id, role: 'CLIENT' }),
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });

const request = (token: string, method = 'GET', body?: unknown) =>
  new Request('http://localhost/api', {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function write(token: string, booking: string, text: string, replyToId?: string) {
  const response = await send(request(token, 'POST', { text, replyToId }), context(booking));
  return response;
}

const remove = (token: string, booking: string, messageId: string) =>
  DELETE(request(token, 'DELETE'), { params: Promise.resolve({ id: booking, messageId }) });

const messages = async (token: string, booking: string) =>
  (await (await list(request(token), context(booking))).json()).items as {
    text: string;
    replyTo: unknown;
  }[];
const rows = async (token: string) => (await (await conversations(request(token))).json()).items;
const counts = async (token: string) => (await (await unread(request(token))).json()).items;

describe('deleting a message for me (real database)', () => {
  it('hides it from the caller only: list, preview, unread count and quotes', async () => {
    const { booking, client, provider } = await world();
    await write(provider, booking, 'Premier');
    const second = (await (await write(provider, booking, 'Secret')).json()).message.id;
    await write(provider, booking, 'Réponse', second);

    expect((await remove(client, booking, second)).status).toBe(200);
    // A second time changes nothing.
    expect((await remove(client, booking, second)).status).toBe(200);

    const mine = await messages(client, booking);
    expect(mine.map((item) => item.text)).toEqual(['Premier', 'Réponse']);
    expect(mine[1].replyTo).toBeNull();
    expect(await counts(client)).toEqual([{ bookingId: booking, count: 2 }]);
    expect((await messages(provider, booking)).map((item) => item.text)).toEqual([
      'Premier',
      'Secret',
      'Réponse',
    ]);
    // It can not be answered by the person who deleted it.
    expect((await write(client, booking, 'Quoi ?', second)).status).toBe(400);
  });

  it('shows the message before it in the inbox, and no row once all are gone', async () => {
    const { booking, client, provider } = await world();
    const first = (await (await write(client, booking, 'Bonjour')).json()).message.id;
    const last = (await (await write(provider, booking, 'Salut')).json()).message.id;

    await remove(client, booking, last);
    expect((await rows(client))[0].lastMessage.text).toBe('Bonjour');
    expect((await rows(provider))[0].lastMessage.text).toBe('Salut');

    await remove(client, booking, first);
    expect(await rows(client)).toEqual([]);
    expect(await prisma.bookingMessage.count()).toBe(2);
  });

  it('answers 404 to anybody else and for a message of another chat', async () => {
    const { booking, client, outsider } = await world();
    const id = (await (await write(client, booking, 'Bonjour')).json()).message.id;

    expect((await remove(outsider, booking, id)).status).toBe(404);
    expect((await remove(client, booking, 'unknown')).status).toBe(404);
    expect(await messages(client, booking)).toHaveLength(1);
  });
});
