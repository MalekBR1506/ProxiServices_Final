import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, PUT } from '@/app/api/provider/availability/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory users, provider profiles and weekly
// availability. The three calls of the transaction are lazy (like Prisma's), so the fake can run them
// in order and put everything back if one of them fails: this is how "all or nothing" is tested.
type Row = Record<string, unknown>;
type Interval = {
  id: string;
  providerId: string;
  weekday: number;
  startMinute: number;
  endMinute: number;
};
// An operation of the fake: lazy (the transaction runs it) and also awaitable on its own, like a PrismaPromise.
type Op = (() => unknown) & PromiseLike<unknown>;
const lazy = (run: () => unknown): Op => {
  const op = run as Op;
  op.then = (resolve, reject) => Promise.resolve(run()).then(resolve, reject);
  return op;
};

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as Row[],
  intervals: [] as unknown[],
  failCreate: false,
}));
const intervals = () => db.intervals as Interval[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn() },
  weeklyAvailability: { deleteMany: vi.fn(), createMany: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-availability-tests-0123456789abcdef';

function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.failCreate = false;
  db.users = [
    { id: 'provider-1', role: 'PROVIDER', name: 'Sami' },
    { id: 'provider-2', role: 'PROVIDER', name: 'Nadia' },
    { id: 'provider-3', role: 'PROVIDER', name: 'No profile' },
    { id: 'client-1', role: 'CLIENT', name: 'Amine' },
    { id: 'admin-1', role: 'ADMIN', name: 'Admin' },
  ];
  db.profiles = [
    { id: 'profile-1', userId: 'provider-1', status: 'APPROVED' },
    { id: 'profile-2', userId: 'provider-2', status: 'APPROVED' },
  ];
  db.intervals = [
    { id: 'a1', providerId: 'profile-1', weekday: 3, startMinute: 600, endMinute: 900 },
    { id: 'a2', providerId: 'profile-1', weekday: 1, startMinute: 540, endMinute: 1020 },
    { id: 'b1', providerId: 'profile-2', weekday: 5, startMinute: 480, endMinute: 720 },
  ];

  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    if (!row) return null;
    const result = pick(row, select);
    if (select.providerProfile) {
      const own = db.profiles.find((profile) => profile.userId === row.id);
      result.providerProfile = own ? { status: own.status } : null;
    }
    return result;
  });
  prismaMock.providerProfile.findUnique.mockReset().mockImplementation(async ({ where }) => {
    const found = db.profiles.find((profile) => profile.userId === where.userId);
    return found ? { id: found.id } : null;
  });

  const list = (providerId: string, select: Record<string, unknown>) =>
    intervals()
      .filter((interval) => interval.providerId === providerId)
      .sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute)
      .map((interval) => pick(interval as unknown as Row, select));

  prismaMock.weeklyAvailability.findMany.mockReset().mockImplementation(({ where, select }) => {
    return lazy(() => list(where.providerId, select));
  });
  prismaMock.weeklyAvailability.deleteMany.mockReset().mockImplementation(({ where }) => {
    return lazy(() => {
      db.intervals = intervals().filter((interval) => interval.providerId !== where.providerId);
      return { count: 0 };
    });
  });
  prismaMock.weeklyAvailability.createMany.mockReset().mockImplementation(({ data }) => {
    return lazy(() => {
      if (db.failCreate) throw new Error('the database failed');
      data.forEach((row: Omit<Interval, 'id'>, index: number) =>
        intervals().push({ id: `new-${index}`, ...row }),
      );
      return { count: data.length };
    });
  });
  prismaMock.$transaction.mockReset().mockImplementation(async (ops: Op[]) => {
    const snapshot = [...intervals()];
    try {
      return ops.map((op) => op());
    } catch (error) {
      db.intervals = snapshot;
      throw error;
    }
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const providerToken = () => tokenOf('provider-1', 'PROVIDER');
const authHeaders = (token: string | null): Record<string, string> =>
  token === null ? {} : { Authorization: `Bearer ${token}` };
const URL = 'http://localhost/api/provider/availability';

async function get(token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return GET(new Request(URL, { headers: authHeaders(bearer) }));
}

async function put(body: unknown, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return PUT(
    new Request(URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders(bearer) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const week = (...items: [number, number, number][]) => ({
  availability: items.map(([weekday, startMinute, endMinute]) => ({
    weekday,
    startMinute,
    endMinute,
  })),
});
const ownIntervals = () =>
  intervals()
    .filter((interval) => interval.providerId === 'profile-1')
    .map(({ weekday, startMinute, endMinute }) => [weekday, startMinute, endMinute]);

describe('GET /api/provider/availability', () => {
  it('returns the week of the logged-in provider, sorted by weekday, and no other provider', async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      availability: [
        { weekday: 1, startMinute: 540, endMinute: 1020 },
        { weekday: 3, startMinute: 600, endMinute: 900 },
      ],
    });
  });

  it('answers an empty week for a provider who never set one', async () => {
    db.intervals = [];
    expect(await (await get()).json()).toEqual({ availability: [] });
  });

  it('answers 404 when the provider has no profile yet', async () => {
    const response = await get(await tokenOf('provider-3', 'PROVIDER'));
    expect(response.status).toBe(404);
  });

  it('answers 401 without a token, 403 for a client and for an admin', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await get(await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect((await get(await tokenOf('admin-1', 'ADMIN'))).status).toBe(403);
    expect(prismaMock.weeklyAvailability.findMany).not.toHaveBeenCalled();
  });
});

describe('PUT /api/provider/availability: replaces the whole week', () => {
  it('replaces the old intervals with the new ones and answers 200 with the new week', async () => {
    const response = await put(week([2, 480, 720], [4, 600, 1080]));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      availability: [
        { weekday: 2, startMinute: 480, endMinute: 720 },
        { weekday: 4, startMinute: 600, endMinute: 1080 },
      ],
    });
    expect(ownIntervals()).toEqual([
      [2, 480, 720],
      [4, 600, 1080],
    ]);
  });

  it('never changes the week of another provider', async () => {
    await put(week([2, 480, 720]));
    expect(intervals().filter((interval) => interval.providerId === 'profile-2')).toHaveLength(1);
    expect(prismaMock.weeklyAvailability.deleteMany).toHaveBeenCalledWith({
      where: { providerId: 'profile-1' },
    });
  });

  it('an empty list clears the week', async () => {
    const response = await put({ availability: [] });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ availability: [] });
    expect(ownIntervals()).toEqual([]);
  });

  it('accepts the edges: 0 to 1440, and the 7 weekdays', async () => {
    const full = week(
      ...([0, 1, 2, 3, 4, 5, 6] as const).map((day): [number, number, number] => [day, 0, 1440]),
    );
    const response = await put(full);
    expect(response.status).toBe(200);
    expect(ownIntervals()).toHaveLength(7);
  });

  it('ignores a providerId in the body: the owner is the caller', async () => {
    const body = {
      availability: [{ weekday: 2, startMinute: 480, endMinute: 720, providerId: 'profile-2' }],
    };
    await put(body);
    expect(ownIntervals()).toEqual([[2, 480, 720]]);
    expect(prismaMock.weeklyAvailability.createMany).toHaveBeenCalledWith({
      data: [{ providerId: 'profile-1', weekday: 2, startMinute: 480, endMinute: 720 }],
    });
  });

  it('is all or nothing: the old week stays if the new one can not be written', async () => {
    db.failCreate = true;
    await expect(put(week([2, 480, 720]))).rejects.toThrow('the database failed');
    expect(ownIntervals()).toEqual([
      [3, 600, 900],
      [1, 540, 1020],
    ]);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it('answers 404 when the provider has no profile yet', async () => {
    const response = await put(week([2, 480, 720]), await tokenOf('provider-3', 'PROVIDER'));
    expect(response.status).toBe(404);
  });
});

describe('PUT /api/provider/availability: errors', () => {
  const INVALID: [string, unknown, string][] = [
    ['a weekday above 6', week([7, 480, 720]), 'availability.0.weekday'],
    ['a negative weekday', week([-1, 480, 720]), 'availability.0.weekday'],
    ['a weekday with decimals', week([1.5, 480, 720]), 'availability.0.weekday'],
    ['a weekday used twice', week([2, 480, 720], [2, 800, 900]), 'availability.1.weekday'],
    ['a negative start', week([2, -1, 720]), 'availability.0.startMinute'],
    ['a start of 1440', week([2, 1440, 1440]), 'availability.0.startMinute'],
    ['an end above 1440', week([2, 480, 1441]), 'availability.0.endMinute'],
    ['an end of 0', week([2, 0, 0]), 'availability.0.endMinute'],
    ['a start equal to the end', week([2, 600, 600]), 'availability.0.endMinute'],
    ['a start after the end', week([2, 700, 600]), 'availability.0.endMinute'],
    [
      'a time that is not a number',
      { availability: [{ weekday: 2, startMinute: '9', endMinute: 720 }] },
      'availability.0.startMinute',
    ],
    [
      'a missing end',
      { availability: [{ weekday: 2, startMinute: 480 }] },
      'availability.0.endMinute',
    ],
    [
      'more than 7 intervals',
      week(...Array.from({ length: 8 }, (_, day): [number, number, number] => [day % 7, 0, 60])),
      'availability',
    ],
    ['no list', {}, 'availability'],
    ['a list that is not a list', { availability: 'monday' }, 'availability'],
  ];

  it.each(INVALID)(
    'answers 400 VALIDATION_ERROR for %s, and changes nothing',
    async (_label, body, field) => {
      const response = await put(body);
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.error.code).toBe('VALIDATION_ERROR');
      expect(json.error.fields).toHaveProperty(field);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(ownIntervals()).toHaveLength(2);
    },
  );

  it('answers 400 for a body that is not a JSON object', async () => {
    for (const body of ['not json', '[]', '"text"', 'null']) {
      const response = await put(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields).toHaveProperty('body');
    }
  });

  it('answers 401 without a token and 403 for a client, before reading the body', async () => {
    expect((await put(week([2, 480, 720]), null)).status).toBe(401);
    expect((await put(week([2, 480, 720]), await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
