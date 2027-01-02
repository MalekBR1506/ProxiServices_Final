import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/provider/agenda/route';
import { monthRange } from '@/lib/booking/agenda';
import { signToken } from '@/lib/auth/session';

// GET /api/provider/agenda. No database: Prisma is a fake with in-memory users and bookings. Tunisia is
// at UTC+1 all year, so 23:00 UTC is already the next day in Tunis.
type Booking = {
  id: string;
  userId: string; // the user account of the provider the booking was sent to
  scheduledAt: Date;
  status: string;
  clientName: string;
  clientPhone: string | null;
  serviceTitle: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
};

const db = vi.hoisted(() => ({
  users: [] as { id: string; role: string; name: string }[],
  bookings: [] as unknown[],
}));
const bookings = () => db.bookings as Booking[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  booking: { findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-agenda-tests-0123456789abcdef';
const at = (iso: string) => new Date(iso);
const make = (id: string, scheduledAt: string, extra: Partial<Booking> = {}): Booking => ({
  id,
  userId: 'provider-1',
  scheduledAt: at(scheduledAt),
  status: 'PENDING',
  clientName: 'Leila',
  clientPhone: '+21620111222',
  serviceTitle: 'Fuite',
  address: '12 rue de Marseille, Tunis',
  latitude: 36.8,
  longitude: 10.18,
  ...extra,
});

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'provider-1', role: 'PROVIDER', name: 'Sami' },
    { id: 'provider-2', role: 'PROVIDER', name: 'Nadia' },
    { id: 'client-1', role: 'CLIENT', name: 'Amine' },
    { id: 'admin-1', role: 'ADMIN', name: 'Admin' },
  ];
  db.bookings = [
    make('b-late', '2026-12-21T13:00:00Z', { status: 'ACCEPTED', clientName: 'Karim' }),
    make('b-early', '2026-12-21T08:00:00Z'),
    make('b-other-day', '2026-12-05T09:00:00Z', { status: 'COMPLETED', serviceTitle: null }),
    make('b-theirs', '2026-12-21T08:00:00Z', { userId: 'provider-2' }),
    make('b-november', '2026-11-30T10:00:00Z'),
    make('b-january', '2027-01-03T10:00:00Z'),
  ];

  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    if (!row) return null;
    const result = Object.fromEntries(
      Object.entries(select)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, (row as Record<string, unknown>)[key]]),
    ) as Record<string, unknown>;
    if (select.providerProfile) result.providerProfile = { status: 'APPROVED' };
    return result;
  });
  prismaMock.booking.findMany.mockReset().mockImplementation(async ({ where, orderBy }) => {
    const { gte, lt } = where.scheduledAt as { gte: Date; lt: Date };
    expect(orderBy).toEqual([{ scheduledAt: 'asc' }, { id: 'asc' }]);
    return bookings()
      .filter(
        (row) =>
          row.userId === where.provider.userId && row.scheduledAt >= gte && row.scheduledAt < lt,
      )
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime() || a.id.localeCompare(b.id))
      .map((row) => ({
        id: row.id,
        scheduledAt: row.scheduledAt,
        status: row.status,
        address: row.address,
        latitude: row.latitude,
        longitude: row.longitude,
        client: { name: row.clientName, phone: row.clientPhone },
        service: row.serviceTitle === null ? null : { title: row.serviceTitle },
      }));
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const URL_BASE = 'http://localhost/api/provider/agenda';

async function agenda(query: string, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await tokenOf('provider-1', 'PROVIDER') : token;
  return GET(
    new Request(`${URL_BASE}${query}`, {
      headers: bearer === null ? {} : { Authorization: `Bearer ${bearer}` },
    }),
  );
}

describe('permissions', () => {
  it('answers 401 without a token', async () => {
    expect((await agenda('?month=2026-12', null)).status).toBe(401);
  });

  it('answers 403 to a client and to an admin', async () => {
    expect((await agenda('?month=2026-12', await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect((await agenda('?month=2026-12', await tokenOf('admin-1', 'ADMIN'))).status).toBe(403);
    expect(prismaMock.booking.findMany).not.toHaveBeenCalled();
  });
});

describe('the month', () => {
  it('is required and must be a real month', async () => {
    for (const query of [
      '',
      '?month=',
      '?month=2026-13',
      '?month=2026-00',
      '?month=2026-1',
      '?month=26-12',
      '?month=2026-12-01',
      '?month=1999-12',
      '?month=abc',
    ]) {
      const response = await agenda(query);
      expect(response.status, query).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.fields.month).toBeDefined();
    }
    expect(prismaMock.booking.findMany).not.toHaveBeenCalled();
  });

  it('is the calendar month in Tunis, from midnight to midnight', () => {
    expect(monthRange('2026-12')).toEqual({
      from: at('2026-11-30T23:00:00Z'),
      to: at('2026-12-31T23:00:00Z'),
    });
    expect(monthRange('2026-02').to).toEqual(at('2026-02-28T23:00:00Z'));
  });
});

describe('the answer', () => {
  it('groups by day, sorted by time, with the count and the right fields', async () => {
    const response = await agenda('?month=2026-12');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      month: '2026-12',
      timeZone: 'Africa/Tunis',
      days: [
        {
          date: '2026-12-05',
          count: 1,
          bookings: [
            {
              id: 'b-other-day',
              scheduledAt: '2026-12-05T09:00:00.000Z',
              status: 'COMPLETED',
              clientName: 'Leila',
              clientPhone: '+21620111222',
              serviceTitle: null,
              address: '12 rue de Marseille, Tunis',
              latitude: 36.8,
              longitude: 10.18,
            },
          ],
        },
        {
          date: '2026-12-21',
          count: 2,
          bookings: [
            {
              id: 'b-early',
              scheduledAt: '2026-12-21T08:00:00.000Z',
              status: 'PENDING',
              clientName: 'Leila',
              clientPhone: null,
              serviceTitle: 'Fuite',
              address: null,
              latitude: null,
              longitude: null,
            },
            {
              id: 'b-late',
              scheduledAt: '2026-12-21T13:00:00.000Z',
              status: 'ACCEPTED',
              clientName: 'Karim',
              clientPhone: '+21620111222',
              serviceTitle: 'Fuite',
              address: '12 rue de Marseille, Tunis',
              latitude: 36.8,
              longitude: 10.18,
            },
          ],
        },
      ],
    });
  });

  it.each([
    ['PENDING', null],
    ['DECLINED', null],
    ['CANCELLED', null],
    ['ACCEPTED', '+21620111222'],
    ['IN_PROGRESS', '+21620111222'],
    ['COMPLETED', '+21620111222'],
  ])('a %s booking gives the phone of the client: %s', async (status, phone) => {
    db.bookings = [make('p1', '2026-12-10T09:00:00Z', { status })];
    const body = await (await agenda('?month=2026-12')).json();
    expect(body.days[0].bookings[0].clientPhone).toBe(phone);
  });

  it('never sends the phone of a booking that is not accepted, even when the database returns it', async () => {
    db.bookings = [
      make('p1', '2026-12-10T09:00:00Z', { status: 'PENDING' }),
      make('p2', '2026-12-10T10:00:00Z', { status: 'DECLINED' }),
      make('p3', '2026-12-10T11:00:00Z', { status: 'CANCELLED' }),
    ];
    const text = await (await agenda('?month=2026-12')).text();
    expect(text).not.toContain('+21620111222');
  });

  it.each([
    ['PENDING', false],
    ['DECLINED', false],
    ['CANCELLED', false],
    ['ACCEPTED', true],
    ['IN_PROGRESS', true],
    ['COMPLETED', true],
  ])('a %s booking gives the address and the position: %s', async (status, shown) => {
    db.bookings = [make('p1', '2026-12-10T09:00:00Z', { status })];
    const [booking] = (await (await agenda('?month=2026-12')).json()).days[0].bookings;
    expect([booking.address, booking.latitude, booking.longitude]).toEqual(
      shown ? ['12 rue de Marseille, Tunis', 36.8, 10.18] : [null, null, null],
    );
  });

  it('never sends the address of a booking that is not accepted, even when the database returns it', async () => {
    db.bookings = [
      make('p1', '2026-12-10T09:00:00Z', { status: 'PENDING' }),
      make('p2', '2026-12-10T10:00:00Z', { status: 'DECLINED' }),
      make('p3', '2026-12-10T11:00:00Z', { status: 'CANCELLED' }),
    ];
    const text = await (await agenda('?month=2026-12')).text();
    expect(text).not.toContain('Marseille');
    expect(text).not.toContain('36.8');
  });

  it('sends a null position for an accepted booking made before positions existed', async () => {
    db.bookings = [
      make('old', '2026-12-10T09:00:00Z', { status: 'ACCEPTED', latitude: null, longitude: null }),
    ];
    const [booking] = (await (await agenda('?month=2026-12')).json()).days[0].bookings;
    expect(booking.address).toBe('12 rue de Marseille, Tunis');
    expect([booking.latitude, booking.longitude]).toEqual([null, null]);
  });

  it('shows every status', async () => {
    const statuses = ['PENDING', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    db.bookings = statuses.map((status, index) =>
      make(`s${index}`, `2026-12-10T${String(index + 6).padStart(2, '0')}:00:00Z`, { status }),
    );
    const body = await (await agenda('?month=2026-12')).json();
    expect(body.days[0].bookings.map((item: { status: string }) => item.status)).toEqual(statuses);
  });

  it('never shows the bookings of another provider', async () => {
    const body = await (await agenda('?month=2026-12')).json();
    const ids = body.days.flatMap((day: { bookings: { id: string }[] }) =>
      day.bookings.map((b) => b.id),
    );
    expect(ids).not.toContain('b-theirs');
    const other = await (
      await agenda('?month=2026-12', await tokenOf('provider-2', 'PROVIDER'))
    ).json();
    expect(other.days).toHaveLength(1);
    expect(other.days[0].bookings[0].id).toBe('b-theirs');
  });

  it('leaves out the bookings of the months before and after', async () => {
    const body = await (await agenda('?month=2026-12')).json();
    const ids = JSON.stringify(body);
    expect(ids).not.toContain('b-november');
    expect(ids).not.toContain('b-january');
  });

  it('puts a booking just before and just after midnight in Tunis on the right day', async () => {
    db.bookings = [
      make('before', '2026-12-20T22:59:59Z'), // 23:59:59 on the 20th in Tunis
      make('after', '2026-12-20T23:00:00Z'), // 00:00 on the 21st in Tunis
      make('first', '2026-11-30T23:00:00Z'), // 00:00 on December 1st in Tunis
      make('last', '2026-12-31T22:59:59Z'), // 23:59:59 on December 31st in Tunis
      make('next-month', '2026-12-31T23:00:00Z'), // January 1st in Tunis
    ];
    const body = await (await agenda('?month=2026-12')).json();
    const byDay = Object.fromEntries(
      body.days.map((day: { date: string; bookings: { id: string }[] }) => [
        day.date,
        day.bookings.map((item) => item.id),
      ]),
    );
    expect(byDay).toEqual({
      '2026-12-01': ['first'],
      '2026-12-20': ['before'],
      '2026-12-21': ['after'],
      '2026-12-31': ['last'],
    });
    const january = await (await agenda('?month=2027-01')).json();
    expect(january.days.map((day: { date: string }) => day.date)).toEqual(['2027-01-01']);
  });

  it('answers an empty list for a month without bookings', async () => {
    const body = await (await agenda('?month=2026-03')).json();
    expect(body).toEqual({ month: '2026-03', timeZone: 'Africa/Tunis', days: [] });
  });

  it('makes one query for the month and reads only the fields it needs (no email)', async () => {
    await agenda('?month=2026-12');
    expect(prismaMock.booking.findMany).toHaveBeenCalledTimes(1);
    const { select, where } = prismaMock.booking.findMany.mock.calls[0][0];
    expect(select).toEqual({
      id: true,
      scheduledAt: true,
      status: true,
      address: true,
      latitude: true,
      longitude: true,
      client: { select: { name: true, phone: true } },
      service: { select: { title: true } },
    });
    expect(where.provider).toEqual({ userId: 'provider-1' });
  });
});
