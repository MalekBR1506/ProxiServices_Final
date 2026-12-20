import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as listRoute } from '@/app/api/notifications/route';
import { PATCH as readRoute } from '@/app/api/notifications/[id]/read/route';
import { POST as readAllRoute } from '@/app/api/notifications/read-all/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The notification routes against the real test database (npm run test:integration): the real
// ordering, skip and take of MariaDB, the real filter on the recipient and the real first readAt.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world() {
  const { user: me } = await createUser({ name: 'Leila Karoui' });
  const { user: other } = await createUser({ name: 'Amine Gharbi' });
  return {
    me,
    other,
    myToken: await signToken({ userId: me.id, role: 'CLIENT' }),
    otherToken: await signToken({ userId: other.id, role: 'CLIENT' }),
  };
}

const call = (token: string, path: string, method = 'GET') =>
  new Request(`http://localhost${path}`, { method, headers: { Authorization: `Bearer ${token}` } });

describe('notification routes (real database)', () => {
  it('lists only my notifications, newest first, with the unread count of all pages', async () => {
    const { me, other, myToken } = await world();
    for (let n = 0; n < 5; n += 1) {
      await prisma.notification.create({
        data: {
          userId: me.id,
          type: 'BOOKING_ACCEPTED',
          title: 'Réservation acceptée',
          body: `n${n}`,
          data: { bookingId: `b${n}` },
          createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
          readAt: n === 0 ? new Date() : null,
        },
      });
    }
    await prisma.notification.create({
      data: { userId: other.id, type: 'BOOKING_REQUESTED', title: 't', body: 'not mine' },
    });

    const first = await (await listRoute(call(myToken, '/api/notifications?limit=2'))).json();
    expect(first).toMatchObject({ page: 1, limit: 2, total: 5, unreadCount: 4 });
    expect(first.items.map((i: { body: string }) => i.body)).toEqual(['n4', 'n3']);
    expect(first.items[0].data).toEqual({ bookingId: 'b4' });

    const third = await (
      await listRoute(call(myToken, '/api/notifications?limit=2&page=3'))
    ).json();
    expect(third.items.map((i: { body: string }) => i.body)).toEqual(['n0']);
  });

  it('marks as read once, keeps the first readAt, and refuses the notification of somebody else', async () => {
    const { me, myToken, otherToken } = await world();
    const created = await prisma.notification.create({
      data: { userId: me.id, type: 'REVIEW_RECEIVED', title: 't', body: 'b' },
    });
    const path = `/api/notifications/${created.id}/read`;

    const foreign = await readRoute(call(otherToken, path, 'PATCH'), {
      params: Promise.resolve({ id: created.id }),
    });
    expect(foreign.status).toBe(404);
    expect(
      (await prisma.notification.findUnique({ where: { id: created.id } }))?.readAt,
    ).toBeNull();

    const params = { params: Promise.resolve({ id: created.id }) };
    const first = await (await readRoute(call(myToken, path, 'PATCH'), params)).json();
    expect(first.notification.readAt).toEqual(expect.any(String));
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const second = await (await readRoute(call(myToken, path, 'PATCH'), params)).json();
    expect(second.notification.readAt).toBe(first.notification.readAt);

    const list = await (await listRoute(call(myToken, '/api/notifications'))).json();
    expect(list.unreadCount).toBe(0);
  });

  it('marks all of mine as read and leaves the others unread', async () => {
    const { me, other, myToken } = await world();
    for (const userId of [me.id, me.id, other.id]) {
      await prisma.notification.create({
        data: { userId, type: 'BOOKING_ACCEPTED', title: 't', body: 'b' },
      });
    }
    const path = '/api/notifications/read-all';

    expect(await (await readAllRoute(call(myToken, path, 'POST'))).json()).toEqual({ updated: 2 });
    expect(await (await readAllRoute(call(myToken, path, 'POST'))).json()).toEqual({ updated: 0 });
    expect(await prisma.notification.count({ where: { userId: me.id, readAt: null } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: other.id, readAt: null } })).toBe(1);
  });
});
