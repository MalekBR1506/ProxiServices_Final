import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as listRoute } from '@/app/api/notifications/route';
import { PATCH as readRoute } from '@/app/api/notifications/[id]/read/route';
import { POST as readAllRoute } from '@/app/api/notifications/read-all/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory tables of users and notifications.
// The fake applies the `where`, the order, `skip` and `take` it receives, so the tests check what the
// routes ask the database for and what comes back.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = { id: string; name: string; phone: string; role: Role };
type NotificationRow = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data: unknown;
  readAt: Date | null;
  createdAt: Date;
};
type Where = { id?: string; userId?: string; readAt?: null };

const { findUnique, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  db: { users: [] as UserRow[], notifications: [] as NotificationRow[] },
}));
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn(async () => undefined) }));
vi.mock('@/lib/prisma', () => {
  const matches = (row: NotificationRow, where: Where) =>
    (where.id === undefined || row.id === where.id) &&
    (where.userId === undefined || row.userId === where.userId) &&
    (where.readAt === undefined || row.readAt === where.readAt);

  const notification = {
    findMany: async ({
      where,
      orderBy,
      skip,
      take,
    }: {
      where: Where;
      orderBy: { createdAt: 'desc' }[];
      skip: number;
      take: number;
    }) => {
      expect(orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
      return db.notifications
        .filter((row) => matches(row, where))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
        .slice(skip, skip + take);
    },
    count: async ({ where }: { where: Where }) =>
      db.notifications.filter((row) => matches(row, where)).length,
    groupBy: async ({ where }: { where: Where }) => {
      const counts = new Map<string, number>();
      for (const row of db.notifications.filter((entry) => matches(entry, where))) {
        counts.set(row.type, (counts.get(row.type) ?? 0) + 1);
      }
      return [...counts].map(([type, all]) => ({ type, _count: { _all: all } }));
    },
    updateMany: async ({ where, data }: { where: Where; data: { readAt: Date } }) => {
      const rows = db.notifications.filter((row) => matches(row, where));
      rows.forEach((row) => (row.readAt = data.readAt));
      return { count: rows.length };
    },
    findFirst: async ({ where }: { where: Where }) =>
      db.notifications.find((row) => matches(row, where)) ?? null,
  };
  const tx = { notification };
  return {
    prisma: {
      user: { findUnique },
      notification,
      $transaction: async (arg: unknown) =>
        typeof arg === 'function'
          ? (arg as (client: typeof tx) => unknown)(tx)
          : Promise.all(arg as Promise<unknown>[]),
    },
  };
});

const SECRET = 'test-secret-for-notification-tests-0123456789abcdef';

function item(n: number, over: Partial<NotificationRow> = {}): NotificationRow {
  return {
    id: `notif-${String(n).padStart(3, '0')}`,
    userId: 'client-1',
    type: 'BOOKING_ACCEPTED',
    title: 'Réservation acceptée',
    body: `Demande numéro ${n}.`,
    data: { bookingId: `booking-${n}` },
    readAt: null,
    // The higher the number, the newer the notification.
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
  ];
  db.notifications = [
    ...Array.from({ length: 25 }, (_, index) => item(index + 1)),
    item(100, { userId: 'client-2' }),
    item(101, { userId: 'provider-user-1', type: 'BOOKING_REQUESTED' }),
  ];
  findUnique.mockReset().mockImplementation(async ({ where }) => {
    const user = db.users.find((u) => u.id === where.id);
    return user ? { ...user, email: `${user.id}@test.tn` } : null;
  });
});

afterEach(() => vi.unstubAllEnvs());

async function authed(url: string, userId: string, init: RequestInit = {}) {
  const role = db.users.find((u) => u.id === userId)?.role ?? 'CLIENT';
  const token = await signToken({ userId, role });
  return new Request(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
}

const list = async (query = '', userId = 'client-1') =>
  listRoute(await authed(`http://localhost/api/notifications${query}`, userId));
const read = async (id: string, userId = 'client-1') =>
  readRoute(
    await authed(`http://localhost/api/notifications/${id}/read`, userId, { method: 'PATCH' }),
    {
      params: Promise.resolve({ id }),
    },
  );

describe('GET /api/notifications', () => {
  it('answers 401 without a login', async () => {
    const response = await listRoute(new Request('http://localhost/api/notifications'));
    expect(response.status).toBe(401);
  });

  it('answers the first page of my notifications, newest first, with the unread count', async () => {
    const response = await list();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body).toMatchObject({ page: 1, limit: 20, total: 25, unreadCount: 25 });
    expect(body.items).toHaveLength(20);
    expect(body.items[0].id).toBe('notif-025');
    expect(body.items[0]).toEqual({
      id: 'notif-025',
      type: 'BOOKING_ACCEPTED',
      title: 'Réservation acceptée',
      body: 'Demande numéro 25.',
      data: { bookingId: 'booking-25' },
      readAt: null,
      createdAt: '2026-12-01T00:25:00.000Z',
    });
  });

  it('never shows the notifications or the userId of somebody else', async () => {
    const body = await (await list('?limit=50')).json();
    expect(body.items.map((n: { id: string }) => n.id)).not.toContain('notif-100');
    expect(JSON.stringify(body)).not.toContain('userId');
    const provider = await (await list('', 'provider-user-1')).json();
    expect(provider.total).toBe(1);
    expect(provider.items[0].type).toBe('BOOKING_REQUESTED');
  });

  it('pages without repeating or skipping a notification', async () => {
    const second = await (await list('?page=2&limit=20')).json();
    expect(second.items.map((n: { id: string }) => n.id)).toEqual([
      'notif-005',
      'notif-004',
      'notif-003',
      'notif-002',
      'notif-001',
    ]);
    const beyond = await (await list('?page=9')).json();
    expect(beyond).toMatchObject({ items: [], total: 25 });
  });

  it('counts all unread notifications, not only the page', async () => {
    for (const row of db.notifications.filter((n) => n.userId === 'client-1').slice(0, 5)) {
      row.readAt = new Date();
    }
    const body = await (await list('?limit=3')).json();
    expect(body.items).toHaveLength(3);
    expect(body.unreadCount).toBe(20);
    expect(body.total).toBe(25);
  });

  it.each(['?page=0', '?page=abc', '?limit=0', '?limit=51', '?limit=1.5'])(
    'answers 400 for %s',
    async (query) => {
      const response = await list(query);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    },
  );
});

describe('PATCH /api/notifications/{id}/read', () => {
  it('answers 401 without a login', async () => {
    const response = await readRoute(
      new Request('http://localhost/api/notifications/notif-001/read', { method: 'PATCH' }),
      { params: Promise.resolve({ id: 'notif-001' }) },
    );
    expect(response.status).toBe(401);
  });

  it('marks my notification as read', async () => {
    const response = await read('notif-001');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { notification } = await response.json();
    expect(notification).toMatchObject({ id: 'notif-001', type: 'BOOKING_ACCEPTED' });
    expect(notification.readAt).toEqual(expect.any(String));
    expect(Object.keys(notification)).not.toContain('userId');
    expect((await (await list()).json()).unreadCount).toBe(24);
  });

  it('keeps the first readAt when called again', async () => {
    db.notifications[0].readAt = new Date('2026-12-01T09:00:00.000Z');
    const { notification } = await (await read('notif-001')).json();
    expect(notification.readAt).toBe('2026-12-01T09:00:00.000Z');
    expect(db.notifications[0].readAt?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
  });

  it('answers 404 for the notification of somebody else, and does not change it', async () => {
    const response = await read('notif-100');
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(db.notifications.find((n) => n.id === 'notif-100')?.readAt).toBeNull();
  });

  it('answers the same 404 for an unknown id and for an absurdly long one', async () => {
    expect((await read('nope')).status).toBe(404);
    expect((await read('x'.repeat(200))).status).toBe(404);
  });
});

describe('POST /api/notifications/read-all', () => {
  const readAll = async (userId = 'client-1') =>
    readAllRoute(
      await authed('http://localhost/api/notifications/read-all', userId, { method: 'POST' }),
    );

  it('answers 401 without a login, and changes nothing', async () => {
    const response = await readAllRoute(
      new Request('http://localhost/api/notifications/read-all', { method: 'POST' }),
    );
    expect(response.status).toBe(401);
    expect(db.notifications.every((n) => n.readAt === null)).toBe(true);
  });

  it('marks all my unread ones and says how many', async () => {
    const response = await readAll();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ updated: 25 });
    expect((await (await list()).json()).unreadCount).toBe(0);
  });

  it('leaves the notifications of the others unread', async () => {
    await readAll();
    const others = db.notifications.filter((n) => n.userId !== 'client-1');
    expect(others).toHaveLength(2);
    expect(others.every((n) => n.readAt === null)).toBe(true);
  });

  it('keeps the readAt of the ones already read, and answers 0 the second time', async () => {
    db.notifications[0].readAt = new Date('2026-12-01T09:00:00.000Z');
    expect(await (await readAll()).json()).toEqual({ updated: 24 });
    expect(db.notifications[0].readAt?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(await (await readAll()).json()).toEqual({ updated: 0 });
  });
});
