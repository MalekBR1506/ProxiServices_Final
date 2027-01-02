import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE } from '@/app/api/account/route';
import { hashPassword } from '@/lib/auth/password';
import { signToken } from '@/lib/auth/session';

// What the deletion does to bookings and reviews (docs/api-contract.md, "Delete my account"): the
// bookings still to come that are PENDING or ACCEPTED are CANCELLED, every other booking is kept as it
// is, and no booking and no review is ever deleted. tests/account/delete-route.test.ts checks the
// query; here a small fake table APPLIES the `where` it receives, so the result is checked.
//
// No database: the fake has no deleteMany for bookings and reviews. If the route ever tried to delete
// one, the call would throw and the test would fail.

type Booking = {
  id: string;
  clientId: string;
  providerUserId: string;
  status: string;
  scheduledAt: Date;
  delayReason?: string | null;
};
// The two updates of the deletion: cancel the bookings to come, and erase the delay reasons.
type Where = {
  status?: { in: string[] };
  scheduledAt?: { gt: Date };
  delayReason?: { not: null };
  OR: ({ clientId: string } | { provider: { userId: string } })[];
};

const { db } = vi.hoisted(() => ({
  db: {
    users: [] as Record<string, unknown>[],
    bookings: [] as Booking[],
    reviews: [] as string[],
  },
}));

vi.mock('@/lib/prisma', () => {
  const tx = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        db.users.find((user) => user.id === where.id) ?? null,
      updateMany: async ({ where, data }: { where: { id: string }; data: object }) => {
        const row = db.users.find((user) => user.id === where.id);
        if (row) Object.assign(row, data);
        return { count: row ? 1 : 0 };
      },
    },
    booking: {
      // Applies the filter like Prisma does: status in the list, a date after the given one, and the
      // user is the client or the user of the provider profile.
      updateMany: async ({
        where,
        data,
      }: {
        where: Where;
        data: { status?: string; delayReason?: null };
      }) => {
        const hits = db.bookings.filter(
          (booking) =>
            (where.status === undefined || where.status.in.includes(booking.status)) &&
            (where.scheduledAt === undefined || booking.scheduledAt > where.scheduledAt.gt) &&
            (where.delayReason === undefined ||
              (booking.delayReason !== undefined && booking.delayReason !== null)) &&
            where.OR.some((condition) =>
              'clientId' in condition
                ? booking.clientId === condition.clientId
                : booking.providerUserId === condition.provider.userId,
            ),
        );
        for (const booking of hits) Object.assign(booking, data);
        return { count: hits.length };
      },
    },
    chatMessage: { deleteMany: async () => ({ count: 0 }) },
    chatConversation: { deleteMany: async () => ({ count: 0 }) },
    notification: { deleteMany: async () => ({ count: 0 }) },
    favourite: { deleteMany: async () => ({ count: 0 }) },
    providerProfile: { updateMany: async () => ({ count: 0 }) },
  };
  return {
    prisma: {
      user: {
        findUnique: async ({ where }: { where: { id: string } }) => {
          const row = db.users.find((user) => user.id === where.id);
          return row ? { ...row } : null;
        },
      },
      $transaction: (work: (client: typeof tx) => unknown) => work(tx),
    },
  };
});

const SECRET = 'test-secret-for-delete-bookings-tests-0123456789abcdef';
const HOUR = 3_600_000;
const future = new Date(Date.now() + 48 * HOUR);
const past = new Date(Date.now() - 48 * HOUR);

function booking(
  id: string,
  status: string,
  scheduledAt: Date,
  clientId = 'client-1',
  providerUserId = 'provider-9',
): Booking {
  return { id, clientId, providerUserId, status, scheduledAt };
}

const statuses = () => Object.fromEntries(db.bookings.map((item) => [item.id, item.status]));

async function deleteAs(id: string, role: 'CLIENT' | 'PROVIDER') {
  return DELETE(
    new Request('http://localhost/api/account', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await signToken({ userId: id, role })}`,
      },
      body: JSON.stringify({ password: 'Demo1234' }),
    }),
  );
}

beforeEach(async () => {
  vi.stubEnv('JWT_SECRET', SECRET);
  const passwordHash = await hashPassword('Demo1234');
  const base = { passwordHash, deletedAt: null, createdAt: new Date('2026-12-01T10:00:00Z') };
  db.users = [
    {
      id: 'client-1',
      name: 'A',
      email: 'a@test.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      ...base,
    },
    {
      id: 'provider-1',
      name: 'B',
      email: 'b@test.tn',
      phone: '+21622123457',
      role: 'PROVIDER',
      ...base,
    },
  ];
  db.reviews = ['review-1', 'review-2'];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a client deletes their account', () => {
  beforeEach(() => {
    db.bookings = [
      booking('future-pending', 'PENDING', future),
      booking('future-accepted', 'ACCEPTED', future),
      booking('past-pending', 'PENDING', past),
      booking('past-accepted', 'ACCEPTED', past),
      booking('in-progress', 'IN_PROGRESS', future),
      booking('completed', 'COMPLETED', past),
      booking('declined', 'DECLINED', future),
      booking('already-cancelled', 'CANCELLED', future),
      booking('someone-else', 'PENDING', future, 'client-2'),
    ];
  });

  it('cancels the bookings still to come that are PENDING or ACCEPTED', async () => {
    const response = await deleteAs('client-1', 'CLIENT');

    expect(response.status).toBe(200);
    expect(statuses()['future-pending']).toBe('CANCELLED');
    expect(statuses()['future-accepted']).toBe('CANCELLED');
  });

  it('keeps every other booking exactly as it was', async () => {
    await deleteAs('client-1', 'CLIENT');

    expect(statuses()).toMatchObject({
      'past-pending': 'PENDING',
      'past-accepted': 'ACCEPTED',
      'in-progress': 'IN_PROGRESS',
      completed: 'COMPLETED',
      declined: 'DECLINED',
      'already-cancelled': 'CANCELLED',
    });
  });

  it('does not touch the booking of somebody else', async () => {
    await deleteAs('client-1', 'CLIENT');

    expect(statuses()['someone-else']).toBe('PENDING');
  });

  it('deletes no booking and no review: they stay, and the user row stays too', async () => {
    await deleteAs('client-1', 'CLIENT');

    expect(db.bookings).toHaveLength(9);
    expect(db.reviews).toEqual(['review-1', 'review-2']);
    expect(db.users.map((user) => user.id)).toContain('client-1');
  });
});

describe('the reason of a delay (a personal text)', () => {
  it('is erased on every booking of the client, past or to come, and the status stays', async () => {
    db.bookings = [
      { ...booking('past-late', 'COMPLETED', past), delayReason: 'Embouteillage à Ariana' },
      { ...booking('future-late', 'ACCEPTED', future), delayReason: 'Panne de voiture' },
      { ...booking('other-late', 'COMPLETED', past, 'client-2'), delayReason: 'Pluie' },
    ];

    await deleteAs('client-1', 'CLIENT');

    expect(db.bookings.map((item) => [item.id, item.status, item.delayReason])).toEqual([
      ['past-late', 'COMPLETED', null],
      ['future-late', 'CANCELLED', null],
      ['other-late', 'COMPLETED', 'Pluie'],
    ]);
  });

  it('is erased on the bookings of a provider who deletes their account', async () => {
    db.bookings = [
      {
        ...booking('provider-late', 'COMPLETED', past, 'client-2', 'provider-1'),
        delayReason: 'Rendez-vous précédent trop long',
      },
    ];

    await deleteAs('provider-1', 'PROVIDER');

    expect(db.bookings[0]).toMatchObject({ status: 'COMPLETED', delayReason: null });
  });
});

describe('a provider deletes their account', () => {
  it('cancels the future PENDING and ACCEPTED bookings that clients made with them', async () => {
    db.bookings = [
      booking('future-pending', 'PENDING', future, 'client-1', 'provider-1'),
      booking('future-accepted', 'ACCEPTED', future, 'client-2', 'provider-1'),
      booking('past-accepted', 'ACCEPTED', past, 'client-1', 'provider-1'),
      booking('completed', 'COMPLETED', past, 'client-1', 'provider-1'),
      booking('other-provider', 'PENDING', future, 'client-1', 'provider-2'),
    ];

    const response = await deleteAs('provider-1', 'PROVIDER');

    expect(response.status).toBe(200);
    expect(statuses()).toEqual({
      'future-pending': 'CANCELLED',
      'future-accepted': 'CANCELLED',
      'past-accepted': 'ACCEPTED',
      completed: 'COMPLETED',
      'other-provider': 'PENDING',
    });
    expect(db.bookings).toHaveLength(5);
    expect(db.reviews).toHaveLength(2);
  });
});
