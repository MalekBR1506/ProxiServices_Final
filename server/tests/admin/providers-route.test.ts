import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH } from '@/app/api/admin/providers/[id]/route';
import { GET } from '@/app/api/admin/providers/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that runs the queries of the routes (filter, order, page,
// select and the conditional update) over in-memory lists, so the real queries are really exercised.
type Profile = {
  id: string;
  status: string;
  bio: string;
  delegation: string;
  ratingAvg: number;
  ratingCount: number;
  servicesCount: number;
  user: {
    name: string;
    email: string;
    phone: string;
    createdAt: Date;
    emailVerifiedAt: Date | null;
    passwordHash: string;
  };
  categories: { slug: string; nameFr: string; nameAr: string; nameEn: string }[];
};

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  profiles: [] as unknown[],
  // The rows of the admin log that were written (and not rolled back).
  log: [] as Record<string, unknown>[],
  // A test sets it to make the insert of the log row fail.
  failLog: false,
  // True while a write goes through the client of the transaction.
  viaTransaction: false,
}));

// A fake of `select`: keeps only the fields asked for, also inside relations.
function applySelect(row: Record<string, unknown>, select: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const [key, picked] of Object.entries(select)) {
    if (!picked) continue;
    const value = key === '_count' ? { services: row.servicesCount } : row[key];
    if (picked === true || key === '_count') {
      result[key] = value;
    } else {
      const nested = (picked as { select: Record<string, unknown> }).select;
      result[key] = Array.isArray(value)
        ? value.map((item) => applySelect(item, nested))
        : applySelect(value as Record<string, unknown>, nested);
    }
  }
  return result;
}

type Where = {
  id?: string;
  status?: string | { in: string[] };
  // The account is not deleted; approving also needs a verified email.
  user?: { deletedAt: null; emailVerifiedAt?: { not: null } };
};
function matches(profile: Profile, where: Where = {}) {
  if (where.id !== undefined && profile.id !== where.id) return false;
  if (where.user?.emailVerifiedAt && !(profile.user.emailVerifiedAt instanceof Date)) return false;
  if (typeof where.status === 'string') return profile.status === where.status;
  if (where.status) return where.status.in.includes(profile.status);
  return true;
}

type OrderBy = ({ id: 'asc' | 'desc' } | { user: { createdAt: 'asc' | 'desc' } })[];
function compare(a: Profile, b: Profile, orderBy: OrderBy) {
  for (const rule of orderBy) {
    const direction = ('id' in rule ? rule.id : rule.user.createdAt) === 'asc' ? 1 : -1;
    const left = 'id' in rule ? a.id : a.user.createdAt.getTime();
    const right = 'id' in rule ? b.id : b.user.createdAt.getTime();
    if (left < right) return -direction;
    if (left > right) return direction;
  }
  return 0;
}

const profiles = () => db.profiles as Profile[];
const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: {
    count: vi.fn(
      async ({ where }: { where: Where }) => profiles().filter((p) => matches(p, where)).length,
    ),
    findMany: vi.fn(
      async ({
        where,
        select,
        orderBy,
        skip,
        take,
      }: {
        where: Where;
        select: Record<string, unknown>;
        orderBy: OrderBy;
        skip: number;
        take: number;
      }) =>
        profiles()
          .filter((p) => matches(p, where))
          .sort((a, b) => compare(a, b, orderBy))
          .slice(skip, skip + take)
          .map((p) => applySelect(p, select)),
    ),
    findUnique: vi.fn(
      async ({ where, select }: { where: Where; select: Record<string, unknown> }) => {
        const found = profiles().find((p) => matches(p, where));
        return found ? applySelect(found, select) : null;
      },
    ),
    updateMany: vi.fn(async ({ where, data }: { where: Where; data: { status: string } }) => {
      if (!db.viaTransaction) throw new Error('the status was changed outside the transaction');
      const found = profiles().filter((p) => matches(p, where));
      for (const profile of found) profile.status = data.status;
      return { count: found.length };
    }),
  },
  adminAction: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (!db.viaTransaction) throw new Error('the log row was written outside the transaction');
      if (db.failLog) throw new Error('the log insert failed');
      db.log.push({ id: `log-${db.log.length + 1}`, createdAt: new Date(), ...data });
      return { id: `log-${db.log.length}` };
    }),
  },
  // Like a real transaction: what the callback changed is undone when it throws.
  $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => {
    const statuses = profiles().map((profile) => profile.status);
    const logged = db.log.length;
    // The client of the transaction: a write only works when it goes through it.
    const through =
      <A, R>(call: (args: A) => Promise<R>) =>
      async (args: A) => {
        db.viaTransaction = true;
        try {
          return await call(args);
        } finally {
          db.viaTransaction = false;
        }
      };
    const tx = {
      providerProfile: {
        updateMany: through(prismaMock.providerProfile.updateMany),
        findUnique: prismaMock.providerProfile.findUnique,
      },
      adminAction: { create: through(prismaMock.adminAction.create) },
    };
    try {
      return await run(tx);
    } catch (error) {
      profiles().forEach((profile, index) => (profile.status = statuses[index]));
      db.log.length = logged;
      throw error;
    }
  }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-admin-providers-tests-0123456789abcdef';
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-04T12:00:00Z');

const person = (id: string, role: string) => ({
  id,
  name: `User ${id}`,
  email: `${id}@proxiservice.tn`,
  phone: '+21622123456',
  role,
  createdAt: new Date('2026-12-01T10:00:00Z'),
});

function makeProfile(number: number, status: string, daysAgo = number): Profile {
  return {
    id: `profile-${String(number).padStart(3, '0')}`,
    status,
    bio: `Bio ${number}`,
    delegation: 'Ben Arous',
    ratingAvg: 4.5,
    ratingCount: 3,
    servicesCount: 2,
    user: {
      name: `Provider ${number}`,
      email: `provider${number}@proxiservice.tn`,
      phone: '+21698765432',
      createdAt: new Date(NOW - daysAgo * DAY),
      // The email is verified by default: the provider has done the first step of the validation.
      emailVerifiedAt: new Date(NOW - daysAgo * DAY + DAY / 2),
      passwordHash: 'must-never-leave-the-server',
    },
    categories: [{ slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' }],
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    person('admin-1', 'ADMIN'),
    person('client-1', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
  ];
  db.profiles = [];
  db.log = [];
  db.failLog = false;
  db.viaTransaction = false;
  for (const mock of [
    prismaMock.adminAction.create,
    prismaMock.$transaction,
    prismaMock.providerProfile.count,
    prismaMock.providerProfile.findMany,
    prismaMock.providerProfile.findUnique,
    prismaMock.providerProfile.updateMany,
  ]) {
    mock.mockClear();
  }
  // Behaves like Prisma for the guard: finds the user by id and returns the fields asked for.
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    return row
      ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]))
      : null;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'ADMIN' | 'CLIENT' | 'PROVIDER') =>
  signToken({ userId, role });
const adminToken = () => tokenOf('admin-1', 'ADMIN');

async function list(query = '', token?: string): Promise<Response> {
  const bearer = token === undefined ? await adminToken() : token;
  return GET(
    new Request(`http://localhost/api/admin/providers${query}`, {
      headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
    }),
  );
}

async function change(id: string, body: unknown, token?: string): Promise<Response> {
  const bearer = token === undefined ? await adminToken() : token;
  return PATCH(
    new Request(`http://localhost/api/admin/providers/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

const ITEM_KEYS = [
  'bio',
  'categories',
  'delegation',
  'email',
  'id',
  'name',
  'phone',
  'ratingAvg',
  'ratingCount',
  'registeredAt',
  'servicesCount',
  'status',
];

describe('GET /api/admin/providers: who can call it', () => {
  it('answers 401 without a token, with a garbage token', async () => {
    for (const token of ['', 'garbage']) {
      const response = await list('', token);

      expect(response.status).toBe(401);
      expect(response.headers.get('www-authenticate')).toBe('Bearer');
      expect(await response.json()).toEqual({
        error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' },
      });
    }
  });

  it.each([
    ['a client', 'client-1', 'CLIENT'],
    ['a provider', 'provider-1', 'PROVIDER'],
  ] as const)('answers 403 for %s, and does not count anything', async (_who, id, role) => {
    const response = await list('', await tokenOf(id, role));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'FORBIDDEN', message: "You don't have access to this." },
    });
    expect(prismaMock.providerProfile.count).not.toHaveBeenCalled();
    expect(prismaMock.providerProfile.findMany).not.toHaveBeenCalled();
  });

  it('answers 200 for an admin, never cached', async () => {
    const response = await list();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('GET /api/admin/providers: the answer', () => {
  it('has items, page, limit and total, and an item has exactly the documented fields', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    const body = await (await list()).json();

    expect(Object.keys(body).sort()).toEqual(['items', 'limit', 'page', 'total']);
    expect(body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(Object.keys(body.items[0]).sort()).toEqual(ITEM_KEYS);
    expect(body.items[0]).toEqual({
      id: 'profile-001',
      name: 'Provider 1',
      email: 'provider1@proxiservice.tn',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      bio: 'Bio 1',
      categories: [{ slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing' }],
      servicesCount: 2,
      ratingAvg: 4.5,
      ratingCount: 3,
      status: 'PENDING',
      registeredAt: new Date(NOW - 1 * DAY).toISOString(),
    });
  });

  it('never sends a password hash, and does not even ask the database for it', async () => {
    db.profiles = [makeProfile(1, 'APPROVED')];

    const text = await (await list()).text();

    expect(text).not.toMatch(/passwordHash|must-never-leave/);
    const { select } = prismaMock.providerProfile.findMany.mock.calls[0][0];
    expect(JSON.stringify(select)).not.toContain('passwordHash');
  });

  it('lists every provider when there is no status, newest account first', async () => {
    db.profiles = [
      makeProfile(1, 'APPROVED', 30),
      makeProfile(2, 'PENDING', 2),
      makeProfile(3, 'SUSPENDED', 10),
      makeProfile(4, 'APPROVED', 1),
    ];

    const { items, total } = await (await list()).json();

    expect(total).toBe(4);
    expect(items.map((item: { id: string }) => item.id)).toEqual([
      'profile-004',
      'profile-002',
      'profile-003',
      'profile-001',
    ]);
  });

  it('breaks ties on the id, so two providers of the same moment always come in the same order', async () => {
    const sameMoment = [
      makeProfile(1, 'APPROVED', 5),
      makeProfile(2, 'APPROVED', 5),
      makeProfile(3, 'APPROVED', 5),
    ];
    db.profiles = sameMoment;

    const { items } = await (await list()).json();

    expect(items.map((item: { id: string }) => item.id)).toEqual([
      'profile-003',
      'profile-002',
      'profile-001',
    ]);
  });

  it.each(['PENDING', 'APPROVED', 'SUSPENDED'])('filters on the status %s', async (status) => {
    db.profiles = [
      makeProfile(1, 'PENDING'),
      makeProfile(2, 'APPROVED'),
      makeProfile(3, 'SUSPENDED'),
      makeProfile(4, 'APPROVED'),
    ];

    const { items, total } = await (await list(`?status=${status}`)).json();

    expect(items.every((item: { status: string }) => item.status === status)).toBe(true);
    expect(total).toBe(items.length);
    expect(total).toBe(status === 'APPROVED' ? 2 : 1);
  });

  it('gives an empty page, not an error, when nothing matches or there is no provider', async () => {
    expect(await (await list()).json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });

    db.profiles = [makeProfile(1, 'APPROVED')];
    expect((await (await list('?status=PENDING')).json()).items).toEqual([]);
  });

  it('counts in the database with the same filter as the page, and loads one page only', async () => {
    db.profiles = Array.from({ length: 25 }, (_unused, index) =>
      makeProfile(index + 1, 'APPROVED'),
    );

    await list('?status=APPROVED&page=2&limit=10');

    expect(prismaMock.providerProfile.count).toHaveBeenCalledWith({
      where: { status: 'APPROVED' },
    });
    const query = prismaMock.providerProfile.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ status: 'APPROVED' });
    expect(query.skip).toBe(10);
    expect(query.take).toBe(10);
    expect(query.orderBy).toEqual([{ user: { createdAt: 'desc' } }, { id: 'desc' }]);
  });
});

describe('GET /api/admin/providers: pages', () => {
  beforeEach(() => {
    db.profiles = Array.from({ length: 25 }, (_unused, index) =>
      makeProfile(index + 1, 'APPROVED', index + 1),
    );
  });
  const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);

  it('has 20 providers per page by default', async () => {
    const body = await (await list()).json();

    expect(body.items).toHaveLength(20);
    expect(body).toMatchObject({ page: 1, limit: 20, total: 25 });
  });

  it('gives the rest on the last page, and no provider twice over all the pages', async () => {
    const pages = [
      await (await list('?limit=10&page=1')).json(),
      await (await list('?limit=10&page=2')).json(),
      await (await list('?limit=10&page=3')).json(),
    ];

    expect(pages.map((page) => page.items.length)).toEqual([10, 10, 5]);
    expect(pages.every((page) => page.total === 25)).toBe(true);
    const all = pages.flatMap(ids);
    expect(new Set(all).size).toBe(25);
  });

  it('gives an empty page after the last one, with the real total', async () => {
    const body = await (await list('?page=9&limit=10')).json();

    expect(body).toMatchObject({ items: [], page: 9, limit: 10, total: 25 });
  });

  it('accepts a limit of 1 and of 50, and keeps unknown parameters out of the way', async () => {
    expect((await (await list('?limit=1')).json()).items).toHaveLength(1);
    expect((await (await list('?limit=50')).json()).items).toHaveLength(25);
    expect((await list('?sort=name&foo=bar')).status).toBe(200);
  });
});

describe('GET /api/admin/providers: 400 VALIDATION_ERROR', () => {
  it.each([
    ['an unknown status', '?status=ACTIVE', { status: 'Must be PENDING, APPROVED or SUSPENDED' }],
    [
      'a status in lower case',
      '?status=pending',
      { status: 'Must be PENDING, APPROVED or SUSPENDED' },
    ],
    ['an empty status', '?status=', { status: 'Must be PENDING, APPROVED or SUSPENDED' }],
    ['page 0', '?page=0', { page: 'Must be an integer of 1 or more' }],
    ['a page that is not a number', '?page=abc', { page: 'Must be an integer of 1 or more' }],
    ['a negative page', '?page=-1', { page: 'Must be an integer of 1 or more' }],
    ['a page with decimals', '?page=1.5', { page: 'Must be an integer of 1 or more' }],
    ['limit 0', '?limit=0', { limit: 'Must be an integer of 1 or more' }],
    ['limit 51', '?limit=51', { limit: 'Must be at most 50' }],
    ['a limit that is not a number', '?limit=ten', { limit: 'Must be an integer of 1 or more' }],
  ])('refuses %s, without touching the database', async (_label, query, fields) => {
    const response = await list(query);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await response.json()).error).toMatchObject({ code: 'VALIDATION_ERROR', fields });
    expect(prismaMock.providerProfile.findMany).not.toHaveBeenCalled();
  });

  it('reports every wrong parameter at once', async () => {
    const response = await list('?status=x&page=0&limit=99');

    expect(Object.keys((await response.json()).error.fields).sort()).toEqual([
      'limit',
      'page',
      'status',
    ]);
  });
});

describe('PATCH /api/admin/providers/[id]: who can call it', () => {
  beforeEach(() => {
    db.profiles = [makeProfile(1, 'PENDING')];
  });

  it('answers 401 without a token and changes nothing', async () => {
    const response = await change('profile-001', { action: 'approve' }, '');

    expect(response.status).toBe(401);
    expect(prismaMock.providerProfile.updateMany).not.toHaveBeenCalled();
    expect(profiles()[0].status).toBe('PENDING');
  });

  it.each([
    ['a client', 'client-1', 'CLIENT'],
    ['a provider', 'provider-1', 'PROVIDER'],
  ] as const)(
    'answers 403 for %s and changes nothing (a provider can not approve themselves)',
    async (_who, id, role) => {
      const response = await change('profile-001', { action: 'approve' }, await tokenOf(id, role));

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: { code: 'FORBIDDEN', message: "You don't have access to this." },
      });
      expect(prismaMock.providerProfile.updateMany).not.toHaveBeenCalled();
      expect(profiles()[0].status).toBe('PENDING');
    },
  );

  it('checks who calls before it reads the body: a client with a broken body still gets 403', async () => {
    const response = await change('profile-001', '{oops', await tokenOf('client-1', 'CLIENT'));

    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/admin/providers/[id]: the transitions', () => {
  it.each([
    ['approve', 'PENDING', 'APPROVED'],
    ['approve', 'SUSPENDED', 'APPROVED'], // reinstated
    ['suspend', 'APPROVED', 'SUSPENDED'],
    ['suspend', 'PENDING', 'SUSPENDED'], // rejected
  ])('%s a %s provider: 200, and the status becomes %s', async (action, from, to) => {
    db.profiles = [makeProfile(1, from)];

    const response = await change('profile-001', { action });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(body)).toEqual(['provider']);
    expect(body.provider.status).toBe(to);
    expect(profiles()[0].status).toBe(to);
  });

  it.each([
    ['approve', 'APPROVED'],
    ['suspend', 'SUSPENDED'],
  ])(
    '%s a provider that is already %s: 409 INVALID_TRANSITION, nothing changes',
    async (action, status) => {
      db.profiles = [makeProfile(1, status)];

      const response = await change('profile-001', { action });

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot ${action} a provider that is ${status}.`,
        },
      });
      expect(profiles()[0].status).toBe(status);
    },
  );

  it('answers with the same provider object as the list', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    const { provider } = await (await change('profile-001', { action: 'approve' })).json();
    const { items } = await (await list()).json();

    expect(Object.keys(provider).sort()).toEqual(ITEM_KEYS);
    expect(provider).toEqual(items[0]);
    expect(JSON.stringify(provider)).not.toMatch(/passwordHash|must-never-leave/);
  });

  it('changes only the status of that provider, with one conditional update', async () => {
    db.profiles = [makeProfile(1, 'PENDING'), makeProfile(2, 'PENDING')];

    await change('profile-001', { action: 'approve' });

    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'profile-001',
        status: { in: ['PENDING', 'SUSPENDED'] },
        // Part of the same update: the account is not deleted and the email is verified, so neither
        // can change between a check and the write.
        user: { deletedAt: null, emailVerifiedAt: { not: null } },
      },
      data: { status: 'APPROVED' },
    });
    expect(profiles().map((profile) => profile.status)).toEqual(['APPROVED', 'PENDING']);
  });

  it('a suspend is a conditional update too: only from PENDING or APPROVED', async () => {
    db.profiles = [makeProfile(1, 'APPROVED')];

    await change('profile-001', { action: 'suspend' });

    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'profile-001',
        status: { in: ['PENDING', 'APPROVED'] },
        user: { deletedAt: null },
      },
      data: { status: 'SUSPENDED' },
    });
  });

  it('two admins at the same moment: the second one gets a 409, never a second change', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    const [first, second] = await Promise.all([
      change('profile-001', { action: 'approve' }),
      change('profile-001', { action: 'approve' }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(profiles()[0].status).toBe('APPROVED');
  });

  it('a provider changed by someone else between the two queries is a 409, not a 500', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];
    prismaMock.providerProfile.updateMany.mockImplementationOnce(async () => {
      profiles()[0].status = 'APPROVED'; // another admin was faster
      return { count: 0 };
    });

    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(409);
    expect((await response.json()).error.message).toBe(
      'Cannot approve a provider that is APPROVED.',
    );
  });

  it('can walk the whole life: pending, approved, suspended, approved again', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];
    const statuses: string[] = [];

    for (const action of ['approve', 'suspend', 'approve']) {
      statuses.push((await (await change('profile-001', { action })).json()).provider.status);
    }

    expect(statuses).toEqual(['APPROVED', 'SUSPENDED', 'APPROVED']);
  });
});

describe('PATCH /api/admin/providers/[id]: the email must be verified to approve', () => {
  const EMAIL_NOT_VERIFIED = {
    error: {
      code: 'EMAIL_NOT_VERIFIED',
      message: 'The email of this provider is not verified yet.',
    },
  };
  const unverified = (number: number, status: string) => {
    const profile = makeProfile(number, status);
    profile.user.emailVerifiedAt = null;
    return profile;
  };

  it('refuses to approve a PENDING provider whose email is not verified: 409 EMAIL_NOT_VERIFIED', async () => {
    db.profiles = [unverified(1, 'PENDING')];

    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(409);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(EMAIL_NOT_VERIFIED);
    expect(profiles()[0].status).toBe('PENDING');
    expect(db.log).toHaveLength(0);
  });

  it('refuses to reinstate a SUSPENDED provider whose email is not verified', async () => {
    db.profiles = [unverified(1, 'SUSPENDED')];

    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('EMAIL_NOT_VERIFIED');
    expect(profiles()[0].status).toBe('SUSPENDED');
  });

  it('approves the same provider once the email is verified', async () => {
    db.profiles = [unverified(1, 'PENDING')];
    expect((await change('profile-001', { action: 'approve' })).status).toBe(409);

    profiles()[0].user.emailVerifiedAt = new Date('2026-12-04T11:00:00Z');
    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(200);
    expect((await response.json()).provider.status).toBe('APPROVED');
    expect(db.log).toHaveLength(1);
  });

  it('can still suspend a provider whose email is not verified (rejecting a sign-up)', async () => {
    db.profiles = [unverified(1, 'PENDING')];

    const response = await change('profile-001', { action: 'suspend' });

    expect(response.status).toBe(200);
    expect((await response.json()).provider.status).toBe('SUSPENDED');
    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'profile-001',
        status: { in: ['PENDING', 'APPROVED'] },
        user: { deletedAt: null },
      },
      data: { status: 'SUSPENDED' },
    });
  });

  it('says INVALID_TRANSITION, not EMAIL_NOT_VERIFIED, when the status does not allow the action anyway', async () => {
    db.profiles = [unverified(1, 'APPROVED')];

    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('INVALID_TRANSITION');
  });

  it('answers 404 for a provider that does not exist, not EMAIL_NOT_VERIFIED', async () => {
    db.profiles = [unverified(1, 'PENDING')];

    expect((await change('profile-999', { action: 'approve' })).status).toBe(404);
  });

  it('does not touch the other providers: only the one that is not verified is refused', async () => {
    db.profiles = [unverified(1, 'PENDING'), makeProfile(2, 'PENDING')];

    expect((await change('profile-001', { action: 'approve' })).status).toBe(409);
    expect((await change('profile-002', { action: 'approve' })).status).toBe(200);
    expect(profiles().map((profile) => profile.status)).toEqual(['PENDING', 'APPROVED']);
  });
});

describe('PATCH /api/admin/providers/[id]: 404 and 400', () => {
  beforeEach(() => {
    db.profiles = [makeProfile(1, 'PENDING')];
  });

  it('answers 404 NOT_FOUND for an id that does not exist', async () => {
    const response = await change('profile-999', { action: 'approve' });

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Provider not found.' },
    });
  });

  it('answers 404 for an id that is far too long, without asking the database', async () => {
    const response = await change('x'.repeat(65), { action: 'approve' });

    expect(response.status).toBe(404);
    expect(prismaMock.providerProfile.updateMany).not.toHaveBeenCalled();
  });

  it('does not take the id of a user for the id of a profile', async () => {
    expect((await change('provider-1', { action: 'approve' })).status).toBe(404);
  });

  it.each([
    ['no action', {}, { action: 'Required' }],
    ['an unknown action', { action: 'delete' }, { action: 'Must be approve or suspend' }],
    ['an action in capitals', { action: 'APPROVE' }, { action: 'Must be approve or suspend' }],
    ['an action that is not a text', { action: 5 }, { action: 'Must be approve or suspend' }],
    ['an action that is null', { action: null }, { action: 'Must be approve or suspend' }],
  ])('answers 400 for %s, and changes nothing', async (_label, body, fields) => {
    const response = await change('profile-001', body);

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatchObject({ code: 'VALIDATION_ERROR', fields });
    expect(prismaMock.providerProfile.updateMany).not.toHaveBeenCalled();
    expect(profiles()[0].status).toBe('PENDING');
  });

  it('answers 400 for a body that is not valid JSON, empty, or not an object', async () => {
    for (const [raw, message] of [
      ['{oops', 'Must be valid JSON'],
      ['', 'Must be valid JSON'],
      ['[]', 'Must be a JSON object'],
      ['"approve"', 'Must be a JSON object'],
      ['null', 'Must be a JSON object'],
    ]) {
      const response = await change('profile-001', raw);

      expect(response.status, raw).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect((await response.json()).error.fields).toEqual({ body: message });
    }
    expect(prismaMock.providerProfile.updateMany).not.toHaveBeenCalled();
  });

  it('ignores fields that are not part of the schema: only the action counts (no status in the body)', async () => {
    const response = await change('profile-001', {
      action: 'approve',
      status: 'SUSPENDED',
      id: 'other',
    });

    expect(response.status).toBe(200);
    expect(profiles()[0].status).toBe('APPROVED');
  });
});

describe('the two admin provider routes', () => {
  it('export only the handler they need', async () => {
    expect(Object.keys(await import('@/app/api/admin/providers/route'))).toEqual(['GET']);
    expect(Object.keys(await import('@/app/api/admin/providers/[id]/route'))).toEqual(['PATCH']);
  });
});

// The admin log (docs/api-contract.md, "Admin"): every approve and suspend writes ONE row, in the same
// transaction as the change of status.
describe('PATCH /api/admin/providers/[id]: the admin log', () => {
  it.each([
    ['approve', 'PENDING', 'PROVIDER_APPROVED'],
    ['approve', 'SUSPENDED', 'PROVIDER_APPROVED'],
    ['suspend', 'APPROVED', 'PROVIDER_SUSPENDED'],
    ['suspend', 'PENDING', 'PROVIDER_SUSPENDED'],
  ])('%s a %s provider writes exactly one row: %s', async (action, from, logged) => {
    db.profiles = [makeProfile(1, from)];

    const response = await change('profile-001', { action });

    expect(response.status).toBe(200);
    expect(db.log).toHaveLength(1);
    expect(db.log[0]).toMatchObject({
      adminId: 'admin-1',
      action: logged,
      targetType: 'PROVIDER',
      targetId: 'profile-001',
      note: null,
    });
    expect(prismaMock.adminAction.create).toHaveBeenCalledTimes(1);
  });

  it('logs the admin who called, and the provider profile id (not the user id)', async () => {
    db.users.push(person('admin-2', 'ADMIN'));
    db.profiles = [makeProfile(7, 'PENDING')];

    await change('profile-007', { action: 'approve' }, await tokenOf('admin-2', 'ADMIN'));

    expect(db.log).toHaveLength(1);
    expect(db.log[0]).toMatchObject({ adminId: 'admin-2', targetId: 'profile-007' });
  });

  it('writes the status change and the log row in ONE transaction, with the same client', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    await change('profile-001', { action: 'approve' });

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.adminAction.create).toHaveBeenCalledTimes(1);
  });

  it('writes the log row after the status change, once per call (two actions, two rows)', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    await change('profile-001', { action: 'approve' });
    await change('profile-001', { action: 'suspend' });

    expect(db.log.map((row) => row.action)).toEqual(['PROVIDER_APPROVED', 'PROVIDER_SUSPENDED']);
    expect(profiles()[0].status).toBe('SUSPENDED');
  });

  it('writes no row for a 404', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    const response = await change('profile-999', { action: 'approve' });

    expect(response.status).toBe(404);
    expect(db.log).toEqual([]);
    expect(prismaMock.adminAction.create).not.toHaveBeenCalled();
  });

  it.each([
    ['approve', 'APPROVED'],
    ['suspend', 'SUSPENDED'],
  ])('writes no row for a 409 (%s a provider that is already %s)', async (action, status) => {
    db.profiles = [makeProfile(1, status)];

    const response = await change('profile-001', { action });

    expect(response.status).toBe(409);
    expect(db.log).toEqual([]);
    expect(prismaMock.adminAction.create).not.toHaveBeenCalled();
  });

  it('writes no row for a bad body, a bad id or a refused caller', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];

    expect((await change('profile-001', { action: 'delete' })).status).toBe(400);
    expect((await change('x'.repeat(200), { action: 'approve' })).status).toBe(404);
    expect((await change('profile-001', { action: 'approve' }, '')).status).toBe(401);
    expect(
      (await change('profile-001', { action: 'approve' }, await tokenOf('client-1', 'CLIENT')))
        .status,
    ).toBe(403);

    expect(db.log).toEqual([]);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rolls the status change back when the log insert fails: 500, and nothing changed', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];
    db.failLog = true;
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await change('profile-001', { action: 'approve' });

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' },
    });
    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledTimes(1);
    expect(profiles()[0].status).toBe('PENDING');
    expect(db.log).toEqual([]);
    errorLog.mockRestore();
  });

  it('says nothing about the error in the 500, and logs no message of it', async () => {
    db.profiles = [makeProfile(1, 'PENDING')];
    db.failLog = true;
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    const text = await (await change('profile-001', { action: 'approve' })).text();

    expect(text).not.toContain('log insert');
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('log insert');
    errorLog.mockRestore();
  });
});
