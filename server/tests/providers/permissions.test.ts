import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as getProfile, PUT as putProfile } from '@/app/api/provider/profile/route';
import { PUT as putService, DELETE as deleteService } from '@/app/api/provider/services/[id]/route';
import { GET as listServices, POST as postService } from '@/app/api/provider/services/route';
import { signToken } from '@/lib/auth/session';

// The permission rules of the provider routes, written once for all of them (the details of each
// route are in tests/provider/). No database: Prisma is replaced by mocks. The user lookup answers
// from a small table; every other query must NOT run when the request is refused, so each of them
// throws and the test also checks that none was called.
const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn(), update: vi.fn() },
  category: { findUnique: vi.fn(), findMany: vi.fn() },
  service: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-permission-tests-0123456789abcdef';

type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
const USERS: Record<string, { role: Role; status: 'APPROVED' | 'SUSPENDED' | null }> = {
  'provider-1': { role: 'PROVIDER', status: 'APPROVED' },
  'provider-2': { role: 'PROVIDER', status: 'APPROVED' },
  'provider-suspended': { role: 'PROVIDER', status: 'SUSPENDED' },
  'client-1': { role: 'CLIENT', status: null },
  'admin-1': { role: 'ADMIN', status: null },
};

// Every query that reads or writes provider data (not the user lookup used to log in).
const dataQueries = () => [
  prismaMock.providerProfile.findUnique,
  prismaMock.providerProfile.update,
  prismaMock.category.findUnique,
  prismaMock.category.findMany,
  prismaMock.service.findFirst,
  prismaMock.service.findMany,
  prismaMock.service.create,
  prismaMock.service.update,
  prismaMock.service.deleteMany,
  prismaMock.$transaction,
];

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  for (const query of dataQueries()) {
    query.mockReset().mockImplementation(() => {
      throw new Error('a provider query ran for a request that must be refused');
    });
  }
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where }) => {
    const user = USERS[where.id];
    if (!user) return null;
    return {
      id: where.id,
      name: 'Test',
      email: `${where.id}@test.tn`,
      phone: null,
      role: user.role,
      createdAt: new Date(0),
      providerProfile: user.status ? { status: user.status } : null,
    };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: Role) => signToken({ userId, role });
const idContext = { params: Promise.resolve({ id: 'service-1' }) };
const json = (method: string, token: string | null, body: unknown = {}) =>
  new Request('http://localhost/api/provider/x', {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(body),
  });

// The six provider routes, each called with a given token (null = no token).
const ROUTES: [string, (token: string | null) => Promise<Response>][] = [
  ['GET /api/provider/profile', (t) => getProfile(json('GET', t))],
  ['PUT /api/provider/profile', (t) => putProfile(json('PUT', t, { bio: 'x' }))],
  ['GET /api/provider/services', (t) => listServices(json('GET', t))],
  [
    'POST /api/provider/services',
    (t) => postService(json('POST', t, { title: 'x', categoryId: 'c' })),
  ],
  [
    'PUT /api/provider/services/{id}',
    (t) => putService(json('PUT', t, { title: 'x', categoryId: 'c' }), idContext),
  ],
  ['DELETE /api/provider/services/{id}', (t) => deleteService(json('DELETE', t), idContext)],
];

function expectNothingRan() {
  for (const query of dataQueries()) expect(query).not.toHaveBeenCalled();
}

describe.each(ROUTES)('%s: who may call it', (_name, call) => {
  it('answers 401 UNAUTHENTICATED without a token', async () => {
    const response = await call(null);
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expectNothingRan();
  });

  it('answers 401 for a token that is not valid', async () => {
    const response = await call('not-a-token');
    expect(response.status).toBe(401);
    expectNothingRan();
  });

  it('answers 401 for a user that no longer exists', async () => {
    const response = await call(await tokenOf('deleted-user', 'PROVIDER'));
    expect(response.status).toBe(401);
    expectNothingRan();
  });

  it('answers 401 for a provider that an admin suspended, even with a valid token', async () => {
    const response = await call(await tokenOf('provider-suspended', 'PROVIDER'));
    expect(response.status).toBe(401);
    expectNothingRan();
  });

  it('answers 403 FORBIDDEN for a client', async () => {
    const response = await call(await tokenOf('client-1', 'CLIENT'));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
    expectNothingRan();
  });

  it('answers 403 FORBIDDEN for an admin', async () => {
    const response = await call(await tokenOf('admin-1', 'ADMIN'));
    expect(response.status).toBe(403);
    expectNothingRan();
  });

  it('uses the role of the database, not the one written in the token', async () => {
    // The token says PROVIDER, but this account is a client.
    const response = await call(await tokenOf('client-1', 'PROVIDER'));
    expect(response.status).toBe(403);
    expectNothingRan();
  });
});

describe('the provider is never taken from the request', () => {
  beforeEach(() => {
    // Each provider has their own profile; service-1 belongs to profile-1, so profile-2 finds nothing.
    prismaMock.providerProfile.findUnique.mockReset().mockImplementation(async ({ where }) => ({
      id: where.userId === 'provider-2' ? 'profile-2' : 'profile-1',
    }));
    prismaMock.category.findUnique.mockReset().mockResolvedValue({ id: 'cat-1' });
    prismaMock.service.findFirst.mockReset().mockResolvedValue(null);
    prismaMock.service.deleteMany.mockReset().mockResolvedValue({ count: 0 });
  });

  it('PUT on a service that belongs to someone else answers 404 and writes nothing', async () => {
    const token = await tokenOf('provider-2', 'PROVIDER');
    const response = await putService(
      json('PUT', token, { title: 'Hijack', categoryId: 'cat-1', providerId: 'profile-1' }),
      idContext,
    );
    expect(response.status).toBe(404);
    expect(prismaMock.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'service-1', providerId: 'profile-2' } }),
    );
    expect(prismaMock.service.update).not.toHaveBeenCalled();
  });

  it('DELETE on a service that belongs to someone else answers 404', async () => {
    const token = await tokenOf('provider-2', 'PROVIDER');
    const response = await deleteService(json('DELETE', token), idContext);
    expect(response.status).toBe(404);
    expect(prismaMock.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'service-1', providerId: 'profile-2' } }),
    );
    expect(prismaMock.service.deleteMany).not.toHaveBeenCalled();
  });
});

describe('invalid data answers 400 VALIDATION_ERROR and writes nothing', () => {
  beforeEach(() => {
    prismaMock.providerProfile.findUnique.mockReset().mockResolvedValue({ id: 'profile-1' });
    prismaMock.category.findUnique.mockReset().mockResolvedValue({ id: 'cat-1' });
    prismaMock.service.findFirst.mockReset().mockResolvedValue({ id: 'service-1' });
  });

  const WRITES: [string, (body: unknown) => Promise<Response>][] = [
    [
      'PUT /api/provider/profile',
      async (body) => putProfile(json('PUT', await tokenOf('provider-1', 'PROVIDER'), body)),
    ],
    [
      'POST /api/provider/services',
      async (body) => postService(json('POST', await tokenOf('provider-1', 'PROVIDER'), body)),
    ],
    [
      'PUT /api/provider/services/{id}',
      async (body) =>
        putService(json('PUT', await tokenOf('provider-1', 'PROVIDER'), body), idContext),
    ],
  ];

  const BAD_BODIES: [string, unknown][] = [
    ['an array', []],
    ['a string', 'text'],
    [
      'an empty title and a price below zero',
      { title: '', categoryId: 'cat-1', priceMin: -5, phone: '12' },
    ],
  ];

  describe.each(WRITES)('%s', (_name, call) => {
    it.each(BAD_BODIES)('refuses %s', async (_label, body) => {
      const response = await call(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
      expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
      expect(prismaMock.service.create).not.toHaveBeenCalled();
      expect(prismaMock.service.update).not.toHaveBeenCalled();
    });
  });
});
