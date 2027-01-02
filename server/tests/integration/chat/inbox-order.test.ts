import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { POST as send } from '@/app/api/bookings/[id]/messages/route';
import { GET as conversations } from '@/app/api/messages/conversations/route';
import { GET as unread } from '@/app/api/messages/unread/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The inbox against the real test database: the order, the unread counts of each side and the moment
// they change.

beforeEach(resetDb);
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
  const { user: admin } = await createUser({ role: 'ADMIN', name: 'Admin' });
  const book = async (hour: number) =>
    (
      await prisma.booking.create({
        data: {
          clientId: client.id,
          providerId: profile.id,
          scheduledAt: new Date(Date.UTC(2027, 0, 5, hour)),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau. Vanne déjà fermée.',
          status: 'ACCEPTED',
        },
      })
    ).id;
  const [first, second] = [await book(9), await book(11)];
  // Old messages, so a message sent now is always the newest.
  const write = (bookingId: string, senderId: string, minute: number) =>
    prisma.bookingMessage.create({
      data: {
        bookingId,
        senderId,
        text: `Message ${minute}`,
        createdAt: new Date(Date.UTC(2026, 11, 1, 10, minute)),
      },
    });
  return {
    first,
    second,
    client,
    providerUser,
    write,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
    adminToken: await signToken({ userId: admin.id, role: 'ADMIN' }),
  };
}

const request = (token: string, method = 'GET', body?: unknown) =>
  new Request('http://localhost/api', {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const context = (id: string) => ({ params: Promise.resolve({ id }) });

type Row = { bookingId: string; unreadCount: number; lastMessage: { text: string } };
const inbox = async (token: string): Promise<Row[]> =>
  (await (await conversations(request(token))).json()).items;
const counts = async (token: string) =>
  (await (await unread(request(token))).json()).items as { bookingId: string; count: number }[];

describe('the order of the inbox (real database)', () => {
  it('puts the latest message on top, and moves a conversation up when it gets a new one', async () => {
    const { first, second, client, providerUser, write, clientToken, providerToken } =
      await world();
    await write(first, client.id, 1);
    await write(second, providerUser.id, 2);

    expect((await inbox(clientToken)).map((row) => row.bookingId)).toEqual([second, first]);
    expect((await inbox(providerToken)).map((row) => row.bookingId)).toEqual([second, first]);

    const response = await send(
      request(clientToken, 'POST', { text: 'Du nouveau' }),
      context(first),
    );

    expect(response.status).toBe(201);
    for (const token of [clientToken, providerToken]) {
      const rows = await inbox(token);
      expect(rows.map((row) => row.bookingId)).toEqual([first, second]);
      expect(rows[0].lastMessage.text).toBe('Du nouveau');
    }
  });

  it('keeps one row per booking, however many messages it has', async () => {
    const { first, client, write, clientToken } = await world();
    for (let minute = 1; minute <= 5; minute += 1) await write(first, client.id, minute);

    expect(await inbox(clientToken)).toHaveLength(1);
  });

  it('is closed to an admin', async () => {
    const { adminToken } = await world();

    expect((await conversations(request(adminToken))).status).toBe(403);
  });
});

describe('the unread counts of the inbox (real database)', () => {
  it('counts the messages of the other party only, on each side', async () => {
    const { first, second, client, providerUser, write, clientToken, providerToken } =
      await world();
    await write(first, providerUser.id, 1);
    await write(first, providerUser.id, 2);
    await write(first, client.id, 3);
    await write(second, client.id, 4);

    const mine = Object.fromEntries(
      (await inbox(clientToken)).map((r) => [r.bookingId, r.unreadCount]),
    );
    const theirs = Object.fromEntries(
      (await inbox(providerToken)).map((r) => [r.bookingId, r.unreadCount]),
    );

    expect(mine).toEqual({ [first]: 2, [second]: 0 });
    expect(theirs).toEqual({ [first]: 1, [second]: 1 });
  });

  it('goes to zero once the chat is read, for the reader only, and agrees with the unread route', async () => {
    const { first, providerUser, write, clientToken, providerToken } = await world();
    await write(first, providerUser.id, 1);
    await write(first, providerUser.id, 2);
    expect(await counts(clientToken)).toEqual([{ bookingId: first, count: 2 }]);

    const read = await markRead(request(clientToken, 'POST'), context(first));

    expect(read.status).toBe(200);
    expect((await inbox(clientToken))[0].unreadCount).toBe(0);
    expect(await counts(clientToken)).toEqual([]);
    // The provider wrote them: nothing changes for them, and they now see them as read.
    expect((await inbox(providerToken))[0].unreadCount).toBe(0);
  });

  it('counts a new message at once', async () => {
    const { first, write, providerToken, clientToken, client } = await world();
    await write(first, client.id, 1);
    expect((await inbox(providerToken))[0].unreadCount).toBe(1);

    await send(request(clientToken, 'POST', { text: 'Encore' }), context(first));

    expect((await inbox(providerToken))[0].unreadCount).toBe(2);
    expect((await counts(providerToken))[0].count).toBe(2);
  });
});
