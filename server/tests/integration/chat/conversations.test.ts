import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET } from '@/app/api/messages/conversations/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The conversations inbox against the real test database: the order, one row per booking and the
// ownership filter.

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
  const { user: leila } = await createUser({ name: 'Leila Karoui' });
  const { user: amine } = await createUser({ name: 'Amine Gharbi' });
  const book = async (clientId: string, hour: number) =>
    (
      await prisma.booking.create({
        data: {
          clientId,
          providerId: profile.id,
          scheduledAt: new Date(Date.UTC(2027, 0, 5, hour)),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau. Vanne déjà fermée.',
          status: 'ACCEPTED',
        },
      })
    ).id;
  const write = (bookingId: string, senderId: string, minute: number) =>
    prisma.bookingMessage.create({
      data: {
        bookingId,
        senderId,
        text: 'Bonjour',
        createdAt: new Date(Date.UTC(2027, 0, 1, 10, minute)),
      },
    });
  return {
    providerUser,
    leila,
    amine,
    book,
    write,
    token: (id: string, role: 'CLIENT' | 'PROVIDER') => signToken({ userId: id, role }),
  };
}

async function inbox(token: string | null) {
  const response = await GET(
    new Request('http://localhost/api/messages/conversations', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
  return { status: response.status, body: await response.json() };
}

describe('GET /api/messages/conversations (real database)', () => {
  it('lists one row per booking with messages, the latest message first', async () => {
    const { providerUser, leila, amine, book, write, token } = await world();
    const older = await book(leila.id, 9);
    const newer = await book(amine.id, 10);
    await book(leila.id, 11); // No message: not a conversation.
    await write(older, leila.id, 1);
    await write(newer, amine.id, 2);
    await write(older, providerUser.id, 3);

    const { status, body } = await inbox(await token(providerUser.id, 'PROVIDER'));

    expect(status).toBe(200);
    expect(body.items).toEqual([
      {
        bookingId: older,
        name: 'Leila Karoui',
        serviceTitle: null,
        trade: null,
        lastMessage: { text: 'Bonjour', mine: true, createdAt: '2027-01-01T10:03:00.000Z' },
        unreadCount: 1,
      },
      {
        bookingId: newer,
        name: 'Amine Gharbi',
        serviceTitle: null,
        trade: null,
        lastMessage: { text: 'Bonjour', mine: false, createdAt: '2027-01-01T10:02:00.000Z' },
        unreadCount: 1,
      },
    ]);
  });

  it('shows a client only their own conversations, with the name of the provider', async () => {
    const { leila, amine, book, write, token } = await world();
    const hers = await book(leila.id, 9);
    await write(hers, leila.id, 1);
    await write(await book(amine.id, 10), amine.id, 2);

    const { body } = await inbox(await token(leila.id, 'CLIENT'));

    expect(body.items).toEqual([
      expect.objectContaining({ bookingId: hers, name: 'Sami Trabelsi', unreadCount: 0 }),
    ]);
  });

  it('counts the unread messages, cuts the preview and names the service and trade', async () => {
    const { providerUser, leila, book, write, token } = await world();
    const id = await book(leila.id, 9);
    const category = await prisma.category.create({
      data: {
        slug: 'plumber',
        nameFr: 'Plombier',
        nameAr: 'سباك',
        nameEn: 'Plumber',
        icon: 'tool',
      },
    });
    const profile = await prisma.providerProfile.update({
      where: { userId: providerUser.id },
      data: { categories: { connect: { id: category.id } } },
    });
    const trade = { nameFr: 'Plombier', nameAr: 'سباك', nameEn: 'Plumber' };
    await write(id, providerUser.id, 1);
    await write(id, providerUser.id, 2);
    await prisma.bookingMessage.create({
      data: {
        bookingId: id,
        senderId: providerUser.id,
        text: '🙂'.repeat(200),
        createdAt: new Date(Date.UTC(2027, 0, 1, 11)),
      },
    });
    const mine = await token(leila.id, 'CLIENT');

    const [row] = (await inbox(mine)).body.items;

    expect(row.unreadCount).toBe(3);
    expect(row.lastMessage.text).toBe('🙂'.repeat(120));
    expect(row).toMatchObject({ serviceTitle: null, trade });

    const service = await prisma.service.create({
      data: {
        providerId: profile.id,
        categoryId: category.id,
        title: 'Réparation de fuite',
        description: 'Recherche et réparation.',
      },
    });
    await prisma.booking.update({ where: { id }, data: { serviceId: service.id } });

    expect((await inbox(mine)).body.items[0]).toMatchObject({
      serviceTitle: 'Réparation de fuite',
      trade,
    });
  });

  it('is empty without a message and refuses a visitor', async () => {
    const { leila, book, token } = await world();
    await book(leila.id, 9);

    expect((await inbox(await token(leila.id, 'CLIENT'))).body).toEqual({ items: [] });
    expect((await inbox(null)).status).toBe(401);
  });
});
