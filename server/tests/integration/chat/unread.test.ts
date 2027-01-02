import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as send } from '@/app/api/bookings/[id]/messages/route';
import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { GET as unread } from '@/app/api/messages/unread/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Unread messages against the real test database: the grouped count, the ownership filter and the
// JSON `data` of the notifications.

beforeEach(resetDb);
afterAll(disconnectDb);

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
  const { user: outsider } = await createUser({ name: 'Amine Gharbi' });
  const book = (hour: number) =>
    prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: profile.id,
        scheduledAt: new Date(Date.UTC(2027, 0, 5, hour)),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        status: 'ACCEPTED',
      },
    });
  return {
    first: await book(9),
    second: await book(11),
    client: await signToken({ userId: client.id, role: 'CLIENT' }),
    provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    outsider: await signToken({ userId: outsider.id, role: 'CLIENT' }),
    providerUser,
  };
}

const context = (id: string) => ({ params: Promise.resolve({ id }) });

const request = (token: string | null, method: string, body?: unknown) =>
  new Request('http://localhost/api', {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const write = (token: string, bookingId: string) =>
  send(request(token, 'POST', { text: 'Bonjour' }), context(bookingId));

const open = (token: string | null, bookingId: string) =>
  markRead(request(token, 'POST'), context(bookingId));

async function counts(token: string) {
  const { items } = await (await unread(request(token, 'GET'))).json();
  return Object.fromEntries(
    items.map((item: { bookingId: string; count: number }) => [item.bookingId, item.count]),
  );
}

describe('unread booking messages (real database)', () => {
  it('counts per booking what the other party wrote, and only for the two parties', async () => {
    const { first, second, client, provider, outsider } = await world();
    await write(client, first.id);
    await write(client, first.id);
    await write(client, second.id);
    await write(provider, second.id);

    expect(await counts(provider)).toEqual({ [first.id]: 2, [second.id]: 1 });
    expect(await counts(client)).toEqual({ [second.id]: 1 });
    expect(await counts(outsider)).toEqual({});
  });

  // `first` and `second` have the same client and provider: since R36 they share one conversation, so
  // opening the chat of one marks the messages and the notifications of both.
  it('marks the whole conversation as read, with its notifications, and nothing else', async () => {
    const { first, second, client, provider, providerUser } = await world();
    await write(client, first.id);
    await write(client, second.id);
    await write(provider, first.id);

    expect(await (await open(provider, first.id)).json()).toEqual({ updated: 2 });
    expect(await (await open(provider, second.id)).json()).toEqual({ updated: 0 });

    expect(await counts(provider)).toEqual({});
    // The message the provider wrote is still unread by the client.
    expect(await counts(client)).toEqual({ [first.id]: 1 });
    const left = await prisma.notification.findMany({
      where: { userId: providerUser.id, readAt: null },
    });
    expect(left).toEqual([]);
  });

  it('refuses anybody else', async () => {
    const { first, client, provider, outsider } = await world();
    await write(client, first.id);

    expect((await open(outsider, first.id)).status).toBe(404);
    expect((await open(null, first.id)).status).toBe(401);
    expect((await unread(request(null, 'GET'))).status).toBe(401);
    expect(await counts(provider)).toEqual({ [first.id]: 1 });
  });
});
