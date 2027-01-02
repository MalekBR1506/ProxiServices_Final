import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as logRoute from '@/app/api/admin/log/route';
import { GET } from '@/app/api/admin/log/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that runs the queries of the route (filter, order, page and
// select) over an in-memory list. The admins of the fake rows have an email, a phone and a password hash,
// so a leak would show.
type Row = {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  note: string | null;
  createdAt: Date;
};

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  log: [] as Row[],
  profiles: [] as { id: string; user: { name: string; email: string } }[],
  admins: {} as Record<string, Record<string, unknown>>,
}));

function pick(row: Record<string, unknown>, select: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const [key, picked] of Object.entries(select)) {
    if (!picked) continue;
    result[key] =
      picked === true
        ? row[key]
        : pick(row[key] as Record<string, unknown>, (picked as { select: never }).select);
  }
  return result;
}

type Where = { targetType?: string; targetId?: string };
const keep =
  (where: Where = {}) =>
  (row: Row) =>
    (where.targetType === undefined || row.targetType === where.targetType) &&
    (where.targetId === undefined || row.targetId === where.targetId);

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  adminAction: {
    count: vi.fn(async ({ where }: { where: Where }) => db.log.filter(keep(where)).length),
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
        orderBy: Record<string, 'asc' | 'desc'>[];
        skip: number;
        take: number;
      }) => {
        expect(orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
        return db.log
          .filter(keep(where))
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() ||
              (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
          )
          .slice(skip, skip + take)
          .map((row) => pick({ ...row, admin: db.admins[row.adminId] }, select));
      },
    ),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  providerProfile: {
    findMany: vi.fn(
      async ({
        where,
        select,
      }: {
        where: { id: { in: string[] } };
        select: Record<string, unknown>;
      }) => db.profiles.filter((p) => where.id.in.includes(p.id)).map((p) => pick(p, select)),
    ),
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-admin-log-tests-0123456789abcdef-0123';

function person(id: string, role: string, name = `User ${id}`) {
  return {
    id,
    name,
    email: `${id}@proxiservice.tn`,
    phone: '+21622123456',
    passwordHash: `hash-of-${id}`,
    role,
    providerProfile: role === 'PROVIDER' ? { status: 'APPROVED' } : null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
}

// The first row is the oldest. `minute` makes the order of the dates easy to read.
function row(id: string, minute: number, over: Partial<Row> = {}): Row {
  return {
    id,
    adminId: 'admin-1',
    action: 'PROVIDER_APPROVED',
    targetType: 'PROVIDER',
    targetId: 'profile-1',
    note: null,
    createdAt: new Date(Date.UTC(2026, 11, 6, 10, minute)),
    ...over,
  };
}

const token = (userId: string, role: string) => signToken({ userId, role: role as 'ADMIN' });
const call = async (query = '', tokenValue?: string, method = 'GET') => {
  const request = new Request(`http://localhost/api/admin/log${query}`, {
    method,
    headers: tokenValue ? { Authorization: `Bearer ${tokenValue}` } : {},
  });
  return GET(request);
};
const asAdmin = async (query = '') => call(query, await token('admin-1', 'ADMIN'));

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    person('admin-1', 'ADMIN', 'Admin One'),
    person('admin-2', 'ADMIN', 'Admin Two'),
    person('client-1', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
  ];
  db.admins = { 'admin-1': db.users[0], 'admin-2': db.users[1] };
  db.log = [];
  db.profiles = [
    { id: 'profile-1', user: { name: 'Sami Plombier', email: 'sami@proxiservice.tn' } },
    { id: 'profile-2', user: { name: 'Leila Peintre', email: 'leila@proxiservice.tn' } },
  ];
  for (const mock of [
    prismaMock.adminAction.count,
    prismaMock.adminAction.findMany,
    prismaMock.providerProfile.findMany,
  ]) {
    mock.mockClear();
  }
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const found = db.users.find((candidate) => candidate.id === where.id);
    return found
      ? Object.fromEntries(Object.keys(select).map((key) => [key, found[key] ?? null]))
      : null;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/admin/log: who can call it', () => {
  it('answers 401 with no token and reads nothing', async () => {
    const response = await call();

    expect(response.status).toBe(401);
    expect(prismaMock.adminAction.findMany).not.toHaveBeenCalled();
    expect(prismaMock.adminAction.count).not.toHaveBeenCalled();
  });

  it.each(['client-1', 'provider-1'])('answers 403 to %s and reads nothing', async (id) => {
    const response = await call('', await token(id, id === 'client-1' ? 'CLIENT' : 'PROVIDER'));

    expect(response.status).toBe(403);
    expect(prismaMock.adminAction.findMany).not.toHaveBeenCalled();
    expect(prismaMock.adminAction.count).not.toHaveBeenCalled();
  });

  it('answers 200 to an admin, with Cache-Control no-store', async () => {
    const response = await asAdmin();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });
  });
});

describe('GET /api/admin/log: the list', () => {
  it('gives the newest first, and the id breaks a tie on the date', async () => {
    db.log = [
      row('log-a', 1),
      row('log-c', 3),
      row('log-b', 2),
      row('log-z', 3), // same date as log-c: the higher id comes first
    ];

    const body = await (await asAdmin()).json();

    expect(body.items.map((item: { id: string }) => item.id)).toEqual([
      'log-z',
      'log-c',
      'log-b',
      'log-a',
    ]);
  });

  it('pages in the database: skip and take, and total counts every row', async () => {
    db.log = Array.from({ length: 25 }, (_unused, index) => row(`log-${index + 100}`, index));

    const first = await (await asAdmin()).json();
    const second = await (await asAdmin('?page=2&limit=10')).json();
    const last = await (await asAdmin('?page=3&limit=10')).json();
    const beyond = await (await asAdmin('?page=9&limit=10')).json();

    expect(first).toMatchObject({ page: 1, limit: 20, total: 25 });
    expect(first.items).toHaveLength(20);
    expect(second).toMatchObject({ page: 2, limit: 10, total: 25 });
    expect(second.items.map((item: { id: string }) => item.id)).toEqual(
      Array.from({ length: 10 }, (_unused, index) => `log-${114 - index}`),
    );
    expect(last.items).toHaveLength(5);
    expect(beyond.items).toEqual([]);
    expect(beyond.total).toBe(25);
    const query = prismaMock.adminAction.findMany.mock.calls.at(-1)?.[0];
    expect(query).toMatchObject({ skip: 80, take: 10 });
  });

  it('accepts a limit of exactly 50', async () => {
    const response = await asAdmin('?limit=50');

    expect(response.status).toBe(200);
    expect((await response.json()).limit).toBe(50);
  });

  it('filters on targetType', async () => {
    db.log = [
      row('log-1', 1),
      row('log-2', 2, {
        targetType: 'REPORT',
        targetId: 'report-1',
        action: 'REPORT_STATUS_CHANGED',
      }),
      row('log-3', 3, {
        targetType: 'REPORT',
        targetId: 'report-2',
        action: 'REPORT_STATUS_CHANGED',
      }),
    ];

    const body = await (await asAdmin('?targetType=REPORT')).json();

    expect(body.total).toBe(2);
    expect(body.items.map((item: { id: string }) => item.id)).toEqual(['log-3', 'log-2']);
  });

  it('filters on targetId, alone or with targetType, and the total follows the filter', async () => {
    db.log = [
      row('log-1', 1),
      row('log-2', 2, { action: 'PROVIDER_SUSPENDED' }),
      row('log-3', 3, { targetId: 'profile-2' }),
      row('log-4', 4, { targetType: 'REPORT', targetId: 'profile-1' }),
    ];

    const alone = await (await asAdmin('?targetId=profile-1')).json();
    const both = await (await asAdmin('?targetType=PROVIDER&targetId=profile-1')).json();
    const none = await (await asAdmin('?targetId=nobody')).json();

    expect(alone.items.map((item: { id: string }) => item.id)).toEqual(['log-4', 'log-2', 'log-1']);
    expect(both.items.map((item: { id: string }) => item.id)).toEqual(['log-2', 'log-1']);
    expect(both.total).toBe(2);
    expect(none).toEqual({ items: [], page: 1, limit: 20, total: 0 });
  });

  it('accepts targetType=USER (the warnings and suspensions of users)', async () => {
    db.log = [
      row('log-1', 1),
      row('log-2', 2, { action: 'USER_WARNED', targetType: 'USER', targetId: 'user-1' }),
    ];

    const response = await asAdmin('?targetType=USER');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.items.map((item: { id: string }) => item.id)).toEqual(['log-2']);
  });
});

describe('GET /api/admin/log: the fields', () => {
  it('gives exactly id, action, targetType, targetId, note, createdAt, admin and targetName', async () => {
    db.log = [row('log-1', 1, { note: 'Documents checked' })];

    const body = await (await asAdmin()).json();

    expect(body.items[0]).toEqual({
      id: 'log-1',
      action: 'PROVIDER_APPROVED',
      targetType: 'PROVIDER',
      targetId: 'profile-1',
      note: 'Documents checked',
      createdAt: '2026-12-06T10:01:00.000Z',
      admin: { id: 'admin-1', name: 'Admin One' },
      targetName: 'Sami Plombier',
    });
  });

  it('never leaks the email, the phone or the password hash of an admin or a provider', async () => {
    db.log = [row('log-1', 1), row('log-2', 2, { adminId: 'admin-2', targetId: 'profile-2' })];

    const text = JSON.stringify(await (await asAdmin()).json());

    for (const secret of [
      '@proxiservice.tn',
      '+216',
      'passwordHash',
      'hash-of-',
      'email',
      'phone',
    ]) {
      expect(text, secret).not.toContain(secret);
    }
    expect(text).toContain('Admin Two');
  });

  it('keeps a null note as null', async () => {
    db.log = [row('log-1', 1)];

    const body = await (await asAdmin()).json();

    expect(body.items[0].note).toBeNull();
  });

  it('gives the name of the provider with ONE query for the whole page, not one per row', async () => {
    db.log = [
      row('log-1', 1, { targetId: 'profile-1' }),
      row('log-2', 2, { targetId: 'profile-2' }),
      row('log-3', 3, { targetId: 'profile-1', action: 'PROVIDER_SUSPENDED' }),
    ];

    const body = await (await asAdmin()).json();

    expect(body.items.map((item: { targetName: string }) => item.targetName)).toEqual([
      'Sami Plombier',
      'Leila Peintre',
      'Sami Plombier',
    ]);
    expect(prismaMock.providerProfile.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.providerProfile.findMany.mock.calls[0][0].where.id.in.sort()).toEqual([
      'profile-1',
      'profile-2',
    ]);
  });

  it('has a null targetName for a provider that does not exist any more', async () => {
    db.log = [row('log-1', 1, { targetId: 'deleted-profile' })];

    const body = await (await asAdmin()).json();

    expect(body.items[0].targetName).toBeNull();
  });

  it('has a null targetName for the other targets, and asks for no provider when there is none', async () => {
    db.log = [
      row('log-1', 1, {
        targetType: 'REPORT',
        targetId: 'profile-1', // the same id as a provider: it must not be mistaken for one
        action: 'REPORT_STATUS_CHANGED',
      }),
    ];

    const body = await (await asAdmin()).json();

    expect(body.items[0].targetName).toBeNull();
    expect(prismaMock.providerProfile.findMany).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/log: bad queries give 400', () => {
  it.each([
    ['page=0'],
    ['page=-1'],
    ['page=abc'],
    ['page=1.5'],
    ['limit=0'],
    ['limit=51'],
    ['limit=1000'],
    ['limit=abc'],
    ['targetType=provider'],
    ['targetType=user'],
    ['targetType='],
    ['targetId='],
    [`targetId=${'x'.repeat(65)}`],
  ])('?%s', async (query) => {
    const response = await asAdmin(`?${query}`);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(prismaMock.adminAction.findMany).not.toHaveBeenCalled();
  });
});

describe('the log can not be changed through the API', () => {
  it('exports only GET: Next.js answers 405 to POST, PATCH, PUT and DELETE', () => {
    expect(Object.keys(logRoute)).toEqual(['GET']);
  });

  it('writes nothing, whatever the call', async () => {
    db.log = [row('log-1', 1)];
    await asAdmin();

    for (const write of [
      prismaMock.adminAction.create,
      prismaMock.adminAction.update,
      prismaMock.adminAction.updateMany,
      prismaMock.adminAction.delete,
      prismaMock.adminAction.deleteMany,
    ]) {
      expect(write).not.toHaveBeenCalled();
    }
  });
});
