import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/favourites/route';
import { DELETE, PUT } from '@/app/api/favourites/[providerId]/route';
import { signToken } from '@/lib/auth/session';
import { listedWhere } from '@/lib/search/listed';

// No database: Prisma is replaced by a fake with in-memory users, provider profiles and favourites.
// The fake applies the listing rule it receives in `where` (status and "at least one service"), so the
// tests check that the routes really ask for it.
type Row = Record<string, unknown>;
type Profile = {
  id: string;
  userId: string;
  status: string;
  services: Row[];
} & Row;
type Favourite = { id: string; userId: string; providerId: string; createdAt: Date };

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as unknown[],
  favourites: [] as unknown[],
}));
const profiles = () => db.profiles as Profile[];
const favourites = () => db.favourites as Favourite[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findFirst: vi.fn() },
  favourite: { count: vi.fn(), findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
}));
// The badges have their own tests (tests/badges/): here no provider has one.
vi.mock('@/lib/badges/batch', () => ({ providerBadgesFor: async () => new Map() }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-favourites-route-tests-0123456789abcdef';
const decimal = (value: number) => ({ toNumber: () => value });

function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

// The listing rule, as the fake reads it from `where`.
function isListed(profile: Profile, where: Row): boolean {
  const services = where.services as { some?: object } | undefined;
  return (
    (where.status === undefined || profile.status === where.status) &&
    (services?.some === undefined || profile.services.length > 0)
  );
}

function makeProfile(id: string, over: Partial<Profile> = {}): Profile {
  return {
    id,
    userId: `user-of-${id}`,
    status: 'APPROVED',
    bio: 'Plombier depuis 10 ans.',
    phone: '+21698765432',
    delegation: 'Ben Arous',
    latitude: 36.7517,
    longitude: 10.2245,
    ratingAvg: 4.5,
    ratingCount: 2,
    user: { name: `Provider ${id}`, email: `${id}@proxiservice.tn`, passwordHash: 'secret' },
    categories: [
      {
        slug: 'plumbing',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'droplet',
      },
    ],
    services: [
      {
        id: `service-${id}`,
        title: 'Fuite',
        priceMin: decimal(40),
        priceMax: null,
        durationMin: 60,
      },
    ],
    ...over,
  };
}

let tick = 0;
function favourite(userId: string, providerId: string): Favourite {
  tick += 1;
  return {
    id: `fav-${tick}`,
    userId,
    providerId,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, 0, tick)),
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  tick = 0;
  db.users = [
    { id: 'client-1', role: 'CLIENT', name: 'Amine', passwordHash: 'secret' },
    { id: 'client-2', role: 'CLIENT', name: 'Leila', passwordHash: 'secret' },
    { id: 'provider-1', role: 'PROVIDER', name: 'Sami', passwordHash: 'secret' },
    { id: 'admin-1', role: 'ADMIN', name: 'Admin', passwordHash: 'secret' },
  ];
  db.profiles = [
    makeProfile('p-ok'),
    makeProfile('p-ok-2'),
    makeProfile('p-pending', { status: 'PENDING' }),
    makeProfile('p-suspended', { status: 'SUSPENDED' }),
    makeProfile('p-no-service', { services: [] }),
    makeProfile('p-own', { userId: 'provider-1' }),
  ];
  db.favourites = [];

  for (const mock of Object.values(prismaMock.favourite)) mock.mockReset();
  prismaMock.providerProfile.findFirst.mockReset();

  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    if (!row) return null;
    const result = pick(row, select);
    if (select.providerProfile) {
      const own = profiles().find((profile) => profile.userId === row.id);
      result.providerProfile = own ? { status: own.status } : null;
    }
    return result;
  });
  prismaMock.providerProfile.findFirst.mockImplementation(async ({ where, select }) => {
    const { id, ...rule } = where;
    const found = profiles().find((profile) => profile.id === id && isListed(profile, rule));
    return found ? pick(found, select) : null;
  });

  const mine = (where: { userId: string; provider?: Row }) =>
    favourites()
      .filter((fav) => fav.userId === where.userId)
      .filter((fav) => {
        if (!where.provider) return true;
        const profile = profiles().find((candidate) => candidate.id === fav.providerId);
        return profile !== undefined && isListed(profile, where.provider);
      });
  prismaMock.favourite.count.mockImplementation(async ({ where }) => mine(where).length);
  prismaMock.favourite.findMany.mockImplementation(
    async ({ where, select, orderBy, skip, take }) => {
      expect(orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
      return mine(where)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(skip, skip + take)
        .map((fav) => {
          const profile = profiles().find((candidate) => candidate.id === fav.providerId)!;
          // `select.provider.select` is providerSelect: keep only the fields it asks for.
          return {
            provider: pick(profile, select.provider.select) as Row,
          };
        });
    },
  );
  prismaMock.favourite.upsert.mockImplementation(async ({ where, create }) => {
    const key = where.userId_providerId;
    const existing = favourites().find(
      (fav) => fav.userId === key.userId && fav.providerId === key.providerId,
    );
    if (existing) return existing;
    const created = favourite(create.userId, create.providerId);
    favourites().push(created);
    return created;
  });
  prismaMock.favourite.deleteMany.mockImplementation(async ({ where }) => {
    const before = favourites().length;
    db.favourites = favourites().filter(
      (fav) => !(fav.userId === where.userId && fav.providerId === where.providerId),
    );
    return { count: before - favourites().length };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const clientToken = () => tokenOf('client-1', 'CLIENT');
const authHeaders = (token: string | null): Record<string, string> =>
  token === null ? {} : { Authorization: `Bearer ${token}` };

const list = (token: string | null, query = '') =>
  GET(new Request(`http://localhost/api/favourites${query}`, { headers: authHeaders(token) }));
const callPut = (token: string | null, providerId: string) =>
  PUT(
    new Request(`http://localhost/api/favourites/${providerId}`, {
      method: 'PUT',
      headers: authHeaders(token),
    }),
    { params: Promise.resolve({ providerId }) },
  );
const callDelete = (token: string | null, providerId: string) =>
  DELETE(
    new Request(`http://localhost/api/favourites/${providerId}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    }),
    { params: Promise.resolve({ providerId }) },
  );

describe('who can call the favourites routes', () => {
  it('answers 401 without a token, on the three routes', async () => {
    for (const response of [
      await list(null),
      await callPut(null, 'p-ok'),
      await callDelete(null, 'p-ok'),
    ]) {
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    }
    expect(prismaMock.favourite.upsert).not.toHaveBeenCalled();
    expect(prismaMock.favourite.deleteMany).not.toHaveBeenCalled();
  });

  it('answers 401 for a token of a user that does not exist', async () => {
    expect((await list(await tokenOf('ghost', 'CLIENT'))).status).toBe(401);
  });

  it.each([
    ['provider', 'provider-1', 'PROVIDER'],
    ['admin', 'admin-1', 'ADMIN'],
  ] as const)('answers 403 for a %s, on the three routes', async (_name, id, role) => {
    const token = await tokenOf(id, role);
    for (const response of [
      await list(token),
      await callPut(token, 'p-ok'),
      await callDelete(token, 'p-ok'),
    ]) {
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('FORBIDDEN');
    }
    expect(prismaMock.favourite.upsert).not.toHaveBeenCalled();
    expect(prismaMock.favourite.deleteMany).not.toHaveBeenCalled();
  });

  it('answers 401 for a suspended provider (old tokens stop working)', async () => {
    db.users.push({ id: 'provider-s', role: 'PROVIDER', name: 'S', passwordHash: 'x' });
    profiles().push(makeProfile('p-s', { userId: 'provider-s', status: 'SUSPENDED' }));
    expect((await list(await tokenOf('provider-s', 'PROVIDER'))).status).toBe(401);
  });

  it('is never cached', async () => {
    expect((await list(await clientToken())).headers.get('Cache-Control')).toBe('no-store');
    expect((await callPut(await clientToken(), 'p-ok')).headers.get('Cache-Control')).toBe(
      'no-store',
    );
  });
});

describe('GET /api/favourites', () => {
  it('answers an empty page for a client without favourites', async () => {
    const response = await list(await clientToken());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });
  });

  it('lists the favourites newest first, as items of the search', async () => {
    favourites().push(favourite('client-1', 'p-ok'), favourite('client-1', 'p-ok-2'));
    favourites().push(favourite('client-2', 'p-ok'));

    const body = await (await list(await clientToken())).json();

    expect(body.total).toBe(2);
    expect(body.items.map((item: Row) => item.id)).toEqual(['p-ok-2', 'p-ok']);
    expect(body.items[0]).toEqual({
      id: 'p-ok-2',
      name: 'Provider p-ok-2',
      bio: 'Plombier depuis 10 ans.',
      delegation: 'Ben Arous',
      latitude: 36.7517,
      longitude: 10.2245,
      ratingAvg: 4.5,
      ratingCount: 2,
      categories: [
        {
          slug: 'plumbing',
          nameFr: 'Plomberie',
          nameAr: 'سباكة',
          nameEn: 'Plumbing',
          icon: 'droplet',
        },
      ],
      services: [
        { id: 'service-p-ok-2', title: 'Fuite', priceMin: 40, priceMax: null, durationMin: 60 },
      ],
      badges: [],
    });
  });

  it('shows only the providers that are listed', async () => {
    for (const id of ['p-ok', 'p-pending', 'p-suspended', 'p-no-service']) {
      favourites().push(favourite('client-1', id));
    }

    const response = await list(await clientToken());
    const body = await response.json();

    expect(body.items.map((item: Row) => item.id)).toEqual(['p-ok']);
    expect(body.total).toBe(1);
    // The route asks the database for the listing rule: the same object as the search.
    expect(prismaMock.favourite.findMany.mock.calls[0][0].where).toEqual({
      userId: 'client-1',
      provider: listedWhere,
    });
  });

  it('never returns the email, the phone or a password hash', async () => {
    favourites().push(favourite('client-1', 'p-ok'));

    const text = await (await list(await clientToken())).text();

    expect(text).not.toMatch(/email|phone|passwordHash|provider-?\d?@proxiservice/);
  });

  it('pages the list', async () => {
    favourites().push(favourite('client-1', 'p-ok'), favourite('client-1', 'p-ok-2'));

    const body = await (await list(await clientToken(), '?page=2&limit=1')).json();

    expect(body.page).toBe(2);
    expect(body.limit).toBe(1);
    expect(body.total).toBe(2);
    expect(body.items.map((item: Row) => item.id)).toEqual(['p-ok']);
  });

  it.each(['?page=0', '?page=abc', '?limit=51', '?limit=0'])(
    'answers 400 for %s',
    async (query) => {
      const response = await list(await clientToken(), query);

      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    },
  );
});

describe('PUT /api/favourites/{providerId}', () => {
  it('saves a listed provider', async () => {
    const response = await callPut(await clientToken(), 'p-ok');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ providerId: 'p-ok', favourite: true });
    expect(favourites().map((fav) => [fav.userId, fav.providerId])).toEqual([['client-1', 'p-ok']]);
  });

  it('is idempotent: twice is still one favourite', async () => {
    const token = await clientToken();

    expect((await callPut(token, 'p-ok')).status).toBe(200);
    expect((await callPut(token, 'p-ok')).status).toBe(200);

    expect(favourites()).toHaveLength(1);
  });

  it('counts a favourite per client', async () => {
    await callPut(await clientToken(), 'p-ok');
    await callPut(await tokenOf('client-2', 'CLIENT'), 'p-ok');

    expect(favourites()).toHaveLength(2);
  });

  it('still answers 200 when another request saved it first (unique index)', async () => {
    prismaMock.favourite.upsert.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: 'P2002' }),
    );

    expect((await callPut(await clientToken(), 'p-ok')).status).toBe(200);
  });

  it('does not hide another database error', async () => {
    prismaMock.favourite.upsert.mockRejectedValueOnce(new Error('connection lost'));

    await expect(callPut(await clientToken(), 'p-ok')).rejects.toThrow('connection lost');
  });

  it.each(['p-unknown', 'p-pending', 'p-suspended', 'p-no-service', 'x'.repeat(65)])(
    'answers 404 for %s, like GET /api/providers/{id}',
    async (providerId) => {
      const response = await callPut(await clientToken(), providerId);

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: 'NOT_FOUND', message: 'Provider not found.' },
      });
      expect(favourites()).toHaveLength(0);
    },
  );
});

describe('DELETE /api/favourites/{providerId}', () => {
  it('removes a favourite', async () => {
    favourites().push(favourite('client-1', 'p-ok'));

    const response = await callDelete(await clientToken(), 'p-ok');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ providerId: 'p-ok', favourite: false });
    expect(favourites()).toHaveLength(0);
  });

  it('is idempotent: removing a missing favourite is a success', async () => {
    const token = await clientToken();
    favourites().push(favourite('client-1', 'p-ok'));

    expect((await callDelete(token, 'p-ok')).status).toBe(200);
    expect((await callDelete(token, 'p-ok')).status).toBe(200);
    expect((await callDelete(token, 'p-unknown')).status).toBe(200);
  });

  it('removes a favourite whose provider is not listed any more', async () => {
    favourites().push(favourite('client-1', 'p-suspended'));

    expect((await callDelete(await clientToken(), 'p-suspended')).status).toBe(200);
    expect(favourites()).toHaveLength(0);
  });

  it('only removes the favourite of the caller', async () => {
    favourites().push(favourite('client-1', 'p-ok'), favourite('client-2', 'p-ok'));

    await callDelete(await clientToken(), 'p-ok');

    expect(favourites().map((fav) => fav.userId)).toEqual(['client-2']);
  });

  it('answers 200 without a query for an id that can not exist', async () => {
    const response = await callDelete(await clientToken(), 'x'.repeat(65));

    expect(response.status).toBe(200);
    expect(prismaMock.favourite.deleteMany).not.toHaveBeenCalled();
  });
});
