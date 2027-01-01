import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from '@/app/api/provider/trade-requests/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory users, provider profiles, categories
// and trade requests.
type Row = Record<string, unknown>;
type Request_ = {
  id: string;
  providerId: string;
  text: string;
  status: string;
  reason: string | null;
  createdAt: Date;
  decidedAt: Date | null;
};

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as Row[],
  categories: [] as Row[],
  requests: [] as unknown[],
  nextId: 1,
}));
const requests = () => db.requests as Request_[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn() },
  category: { findMany: vi.fn() },
  tradeRequest: { findMany: vi.fn(), create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-trade-request-tests-0123456789abcdef';
const at = (iso: string) => new Date(iso);

function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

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
  db.categories = [
    { nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' },
    { nameFr: 'Électricité', nameAr: 'كهرباء', nameEn: 'Electricity' },
  ];
  db.requests = [
    {
      id: 'tr-old',
      providerId: 'profile-1',
      text: 'Apiculteur',
      status: 'REFUSED',
      reason: 'Hors service',
      createdAt: at('2026-12-01T10:00:00Z'),
      decidedAt: at('2026-12-02T10:00:00Z'),
    },
    {
      id: 'tr-new',
      providerId: 'profile-1',
      text: 'Pisciniste',
      status: 'PENDING',
      reason: null,
      createdAt: at('2026-12-10T10:00:00Z'),
      decidedAt: null,
    },
    {
      id: 'tr-other',
      providerId: 'profile-2',
      text: 'Vitrier',
      status: 'PENDING',
      reason: null,
      createdAt: at('2026-12-11T10:00:00Z'),
      decidedAt: null,
    },
  ] satisfies Request_[];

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
  prismaMock.category.findMany.mockReset().mockImplementation(async () => db.categories);
  // The lock of the provider row (SELECT ... FOR UPDATE): the fake only records that it was asked.
  prismaMock.$queryRaw.mockReset().mockImplementation(async () => [{ id: 'locked' }]);
  // The interactive transaction runs its callback with the same fake as `tx`.
  prismaMock.$transaction
    .mockReset()
    .mockImplementation(async (callback: (tx: typeof prismaMock) => unknown) =>
      callback(prismaMock),
    );
  prismaMock.tradeRequest.findMany
    .mockReset()
    .mockImplementation(async ({ where, select, orderBy }) => {
      let rows = requests().filter(
        (row) =>
          row.providerId === where.providerId && (!where.status || row.status === where.status),
      );
      if (orderBy) {
        rows = rows.sort(
          (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
        );
      }
      return rows.map((row) => pick(row as unknown as Row, select));
    });
  prismaMock.tradeRequest.create.mockReset().mockImplementation(async ({ data, select }) => {
    const row: Request_ = {
      id: `new-${db.nextId++}`,
      status: 'PENDING',
      reason: null,
      createdAt: at('2026-12-18T10:00:00Z'),
      decidedAt: null,
      ...data,
    };
    requests().push(row);
    return pick(row as unknown as Row, select);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const URL_ = 'http://localhost/api/provider/trade-requests';

async function get(token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await tokenOf('provider-1', 'PROVIDER') : token;
  return GET(
    new Request(URL_, { headers: bearer === null ? {} : { Authorization: `Bearer ${bearer}` } }),
  );
}

async function post(body: unknown, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await tokenOf('provider-1', 'PROVIDER') : token;
  return POST(
    new Request(URL_, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer === null ? {} : { Authorization: `Bearer ${bearer}` }),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

describe('permissions', () => {
  it('answers 401 without a token, on both methods', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await post({ text: 'Pisciniste' }, null)).status).toBe(401);
  });

  it('answers 403 to a client and to an admin, and writes nothing', async () => {
    for (const token of [await tokenOf('client-1', 'CLIENT'), await tokenOf('admin-1', 'ADMIN')]) {
      expect((await get(token)).status).toBe(403);
      expect((await post({ text: 'Vitrerie' }, token)).status).toBe(403);
    }
    expect(prismaMock.tradeRequest.create).not.toHaveBeenCalled();
  });

  it('answers 404 to a provider without a profile', async () => {
    const token = await tokenOf('provider-3', 'PROVIDER');
    expect((await get(token)).status).toBe(404);
    expect((await post({ text: 'Vitrerie' }, token)).status).toBe(404);
  });
});

describe('GET /api/provider/trade-requests', () => {
  it('lists only my requests, the newest first, with the real fields', async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      tradeRequests: [
        {
          id: 'tr-new',
          text: 'Pisciniste',
          status: 'PENDING',
          reason: null,
          createdAt: '2026-12-10T10:00:00.000Z',
          decidedAt: null,
        },
        {
          id: 'tr-old',
          text: 'Apiculteur',
          status: 'REFUSED',
          reason: 'Hors service',
          createdAt: '2026-12-01T10:00:00.000Z',
          decidedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
    });
  });

  it('answers an empty list when there is no request', async () => {
    db.requests = [];
    expect(await (await get()).json()).toEqual({ tradeRequests: [] });
  });
});

describe('POST /api/provider/trade-requests', () => {
  it('creates a PENDING request with the trimmed text, for the provider of the token', async () => {
    const response = await post({ text: '  Maître nageur  ', providerId: 'profile-2' });
    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body.tradeRequest).toMatchObject({
      text: 'Maître nageur',
      status: 'PENDING',
      reason: null,
      decidedAt: null,
    });
    expect(prismaMock.tradeRequest.create.mock.calls[0][0].data).toEqual({
      providerId: 'profile-1',
      text: 'Maître nageur',
    });
  });

  it('refuses a text that is too short, too long, missing or not a string', async () => {
    for (const body of [
      { text: 'ab' },
      { text: '  ab  ' },
      { text: 'x'.repeat(61) },
      {},
      { text: 5 },
    ]) {
      const response = await post(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      const answer = await response.json();
      expect(answer.error.code).toBe('VALIDATION_ERROR');
      expect(answer.error.fields.text).toBeDefined();
    }
    expect((await post({ text: 'abc' })).status).toBe(201);
    expect((await post({ text: 'y'.repeat(60) })).status).toBe(201);
  });

  it('refuses a body that is not a JSON object', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post([])).status).toBe(400);
    expect(prismaMock.tradeRequest.create).not.toHaveBeenCalled();
  });

  it('refuses the name of an existing trade in French, Arabic or English, in any case', async () => {
    for (const text of [
      'plomberie',
      'PLOMBERIE',
      ' Plumbing ',
      'سباكة',
      'electricity',
      'Électricité',
    ]) {
      const response = await post({ text });
      expect(response.status, text).toBe(409);
      const body = await response.json();
      expect(body.error.code).toBe('TRADE_ALREADY_LISTED');
      expect(body.error.fields).toBeUndefined();
    }
    expect(prismaMock.tradeRequest.create).not.toHaveBeenCalled();
  });

  it('refuses a second PENDING request with the same text, in any case, with 409', async () => {
    const response = await post({ text: ' PISCINISTE ' });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('TRADE_REQUEST_EXISTS');
    expect(prismaMock.tradeRequest.create).not.toHaveBeenCalled();
  });

  it('accepts again a text whose earlier request was refused', async () => {
    expect((await post({ text: 'apiculteur' })).status).toBe(201);
  });

  it('lets another provider ask for the same text', async () => {
    const token = await tokenOf('provider-2', 'PROVIDER');
    expect((await post({ text: 'Pisciniste' }, token)).status).toBe(201);
  });

  it('locks the row of the provider before it reads the pending requests', async () => {
    expect((await post({ text: 'Vitrier' })).status).toBe(201);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    const [sql, providerId] = prismaMock.$queryRaw.mock.calls[0] as [TemplateStringsArray, string];
    expect(sql.join('?')).toMatch(/FROM provider_profiles WHERE id = \? FOR UPDATE/);
    expect(providerId).toBe('profile-1');
    const lockOrder = prismaMock.$queryRaw.mock.invocationCallOrder[0];
    const readOrder = prismaMock.tradeRequest.findMany.mock.invocationCallOrder[0];
    expect(lockOrder).toBeLessThan(readOrder);
  });

  it('refuses a sixth PENDING request with 409 TOO_MANY_TRADE_REQUESTS', async () => {
    for (const text of ['Vitrier', 'Tapissier', 'Ramoneur', 'Paysagiste']) {
      expect((await post({ text })).status, text).toBe(201);
    }
    // 5 PENDING now (Pisciniste and the 4 above).
    const response = await post({ text: 'Serrurier auto' });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('TOO_MANY_TRADE_REQUESTS');
    expect(
      requests().filter((row) => row.providerId === 'profile-1' && row.status === 'PENDING'),
    ).toHaveLength(5);
  });

  it('does not count the requests that were accepted or refused in the limit', async () => {
    // profile-1 has 1 PENDING and 1 REFUSED request: 4 more PENDING ones are still allowed.
    for (const text of ['Vitrier', 'Tapissier', 'Ramoneur', 'Paysagiste']) {
      expect((await post({ text })).status, text).toBe(201);
    }
  });

  it('answers the same text as a duplicate, not as the limit, when the provider is at the limit', async () => {
    for (const text of ['Vitrier', 'Tapissier', 'Ramoneur', 'Paysagiste']) await post({ text });
    const response = await post({ text: 'pisciniste' });
    expect((await response.json()).error.code).toBe('TRADE_REQUEST_EXISTS');
  });
});
