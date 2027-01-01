import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE } from '@/app/api/provider/time-off/[id]/route';
import { GET, POST } from '@/app/api/provider/time-off/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory users, provider profiles and time offs.
type Row = Record<string, unknown>;
type TimeOff = { id: string; providerId: string; from: Date; to: Date; reason: string | null };

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as Row[],
  timeOffs: [] as unknown[],
  nextId: 1,
}));
const timeOffs = () => db.timeOffs as TimeOff[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn() },
  timeOff: { findMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-time-off-tests-0123456789abcdef';

function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

const at = (iso: string) => new Date(iso);

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.nextId = 1;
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
  db.timeOffs = [
    {
      id: 'off-2',
      providerId: 'profile-1',
      from: at('2026-12-24T08:00:00Z'),
      to: at('2026-12-27T20:00:00Z'),
      reason: 'Vacances',
    },
    {
      id: 'off-1',
      providerId: 'profile-1',
      from: at('2026-12-01T08:00:00Z'),
      to: at('2026-12-02T08:00:00Z'),
      reason: null,
    },
    {
      id: 'off-other',
      providerId: 'profile-2',
      from: at('2026-12-10T08:00:00Z'),
      to: at('2026-12-11T08:00:00Z'),
      reason: 'Autre',
    },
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
  prismaMock.timeOff.findMany.mockReset().mockImplementation(async ({ where, select }) =>
    timeOffs()
      .filter((row) => row.providerId === where.providerId)
      .sort((a, b) => a.from.getTime() - b.from.getTime())
      .map((row) => pick(row as unknown as Row, select)),
  );
  prismaMock.timeOff.create.mockReset().mockImplementation(async ({ data, select }) => {
    const row: TimeOff = { id: `new-${db.nextId++}`, ...data };
    timeOffs().push(row);
    return pick(row as unknown as Row, select);
  });
  prismaMock.timeOff.findFirst.mockReset().mockImplementation(async ({ where, select }) => {
    const found = timeOffs().find(
      (row) => row.id === where.id && row.providerId === where.providerId,
    );
    return found ? pick(found as unknown as Row, select) : null;
  });
  prismaMock.timeOff.deleteMany.mockReset().mockImplementation(async ({ where }) => {
    const before = timeOffs().length;
    db.timeOffs = timeOffs().filter(
      (row) => !(row.id === where.id && row.providerId === where.providerId),
    );
    return { count: before - timeOffs().length };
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
const URL = 'http://localhost/api/provider/time-off';
const context = (id: string) => ({ params: Promise.resolve({ id }) });

async function get(token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return GET(new Request(URL, { headers: authHeaders(bearer) }));
}

async function post(body: unknown, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return POST(
    new Request(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(bearer) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

async function del(id: string, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return DELETE(
    new Request(`${URL}/${id}`, { method: 'DELETE', headers: authHeaders(bearer) }),
    context(id),
  );
}

const valid = { from: '2026-12-30T08:00:00Z', to: '2027-01-02T20:00:00Z', reason: 'Voyage' };
const ids = () =>
  timeOffs()
    .map((row) => row.id)
    .sort();

describe('GET /api/provider/time-off', () => {
  it('returns the time off of the logged-in provider only, the first to start first', async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      timeOffs: [
        {
          id: 'off-1',
          from: '2026-12-01T08:00:00.000Z',
          to: '2026-12-02T08:00:00.000Z',
          reason: null,
        },
        {
          id: 'off-2',
          from: '2026-12-24T08:00:00.000Z',
          to: '2026-12-27T20:00:00.000Z',
          reason: 'Vacances',
        },
      ],
    });
  });

  it('answers an empty list for a provider without time off', async () => {
    db.timeOffs = [];
    expect(await (await get()).json()).toEqual({ timeOffs: [] });
  });

  it('answers 404 when the provider has no profile yet', async () => {
    expect((await get(await tokenOf('provider-3', 'PROVIDER'))).status).toBe(404);
  });

  it('answers 401 without a token, and 403 for a client and for an admin', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await get(await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect((await get(await tokenOf('admin-1', 'ADMIN'))).status).toBe(403);
    expect(prismaMock.timeOff.findMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/provider/time-off', () => {
  it('creates a time off for the caller and answers 201 with it', async () => {
    const response = await post(valid);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      timeOff: {
        id: 'new-1',
        from: '2026-12-30T08:00:00.000Z',
        to: '2027-01-02T20:00:00.000Z',
        reason: 'Voyage',
      },
    });
    expect(timeOffs().find((row) => row.id === 'new-1')?.providerId).toBe('profile-1');
  });

  it('accepts a time off without a reason, and stores an empty reason as null', async () => {
    const without = await post({ from: valid.from, to: valid.to });
    expect((await without.json()).timeOff.reason).toBeNull();
    const empty = await post({ ...valid, reason: '   ' });
    expect(empty.status).toBe(201);
    expect((await empty.json()).timeOff.reason).toBeNull();
  });

  it('accepts a date with an offset and answers it in UTC', async () => {
    const response = await post({
      from: '2026-12-30T09:00:00+01:00',
      to: '2026-12-31T09:00:00+01:00',
    });
    expect(response.status).toBe(201);
    expect((await response.json()).timeOff.from).toBe('2026-12-30T08:00:00.000Z');
  });

  it('keeps Arabic text in the reason, trimmed', async () => {
    const response = await post({ ...valid, reason: '  عطلة  ' });
    expect((await response.json()).timeOff.reason).toBe('عطلة');
  });

  it('never takes the provider from the body', async () => {
    await post({ ...valid, providerId: 'profile-2' });
    expect(timeOffs().find((row) => row.id === 'new-1')?.providerId).toBe('profile-1');
  });

  it('answers 404 when the provider has no profile yet', async () => {
    expect((await post(valid, await tokenOf('provider-3', 'PROVIDER'))).status).toBe(404);
  });

  const INVALID: [string, unknown, string][] = [
    ['a from after the to', { from: valid.to, to: valid.from }, 'to'],
    ['a from equal to the to', { from: valid.from, to: valid.from }, 'to'],
    ['a missing from', { to: valid.to }, 'from'],
    ['a missing to', { from: valid.from }, 'to'],
    ['a date that is not a date', { from: 'tomorrow', to: valid.to }, 'from'],
    ['a date without a time', { from: '2026-12-30', to: valid.to }, 'from'],
    ['a date that is a number', { from: 1767000000, to: valid.to }, 'from'],
    ['a reason that is too long', { ...valid, reason: 'a'.repeat(201) }, 'reason'],
    ['a reason that is not text', { ...valid, reason: 5 }, 'reason'],
  ];

  it.each(INVALID)(
    'answers 400 VALIDATION_ERROR for %s, and creates nothing',
    async (_label, body, field) => {
      const response = await post(body);
      expect(response.status).toBe(400);
      const json = await response.json();
      expect(json.error.code).toBe('VALIDATION_ERROR');
      expect(json.error.fields).toHaveProperty(field);
      expect(prismaMock.timeOff.create).not.toHaveBeenCalled();
    },
  );

  it('accepts a reason of exactly 200 characters', async () => {
    expect((await post({ ...valid, reason: 'a'.repeat(200) })).status).toBe(201);
  });

  it('answers 400 for a body that is not a JSON object', async () => {
    for (const body of ['not json', '[]', '"text"']) {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields).toHaveProperty('body');
    }
  });

  it('answers 401 without a token and 403 for a client, and creates nothing', async () => {
    expect((await post(valid, null)).status).toBe(401);
    expect((await post(valid, await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect(prismaMock.timeOff.create).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/provider/time-off/{id}', () => {
  it('deletes the time off of the caller and answers 200 with the deleted one', async () => {
    const response = await del('off-2');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      timeOff: {
        id: 'off-2',
        from: '2026-12-24T08:00:00.000Z',
        to: '2026-12-27T20:00:00.000Z',
        reason: 'Vacances',
      },
    });
    expect(ids()).toEqual(['off-1', 'off-other']);
  });

  it('answers 404 NOT_FOUND the second time', async () => {
    await del('off-2');
    const again = await del('off-2');
    expect(again.status).toBe(404);
    expect((await again.json()).error.code).toBe('NOT_FOUND');
  });

  it('answers 404 for the time off of another provider, and does not delete it', async () => {
    const response = await del('off-other');
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(ids()).toContain('off-other');
    expect(prismaMock.timeOff.deleteMany).not.toHaveBeenCalled();
  });

  it('gives the same 404 for another provider’s id, an unknown id and a bad id', async () => {
    const other = await (await del('off-other')).json();
    const unknown = await (await del('nope')).json();
    const tooLong = await del('x'.repeat(65));
    expect(unknown).toEqual(other);
    expect(tooLong.status).toBe(404);
  });

  it('puts the owner in the delete too, so it can never remove another provider’s time off', async () => {
    await del('off-1');
    expect(prismaMock.timeOff.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'off-1', providerId: 'profile-1' } }),
    );
    expect(prismaMock.timeOff.deleteMany).toHaveBeenCalledWith({
      where: { id: 'off-1', providerId: 'profile-1' },
    });
  });

  it('answers 404 when the provider has no profile yet', async () => {
    expect((await del('off-1', await tokenOf('provider-3', 'PROVIDER'))).status).toBe(404);
  });

  it('answers 401 without a token and 403 for a client, and deletes nothing', async () => {
    expect((await del('off-1', null)).status).toBe(401);
    expect((await del('off-1', await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect(ids()).toHaveLength(3);
  });
});
