import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from '@/app/api/provider/services/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory users, provider profiles, categories
// and services. Prices are stored like Prisma returns them (an object with `toNumber`).
type Row = Record<string, unknown>;
type Service = {
  id: string;
  providerId: string;
  categoryId: string;
  title: string;
  description: string;
  priceMin: { toNumber: () => number } | null;
  priceMax: { toNumber: () => number } | null;
  durationMin: number | null;
};

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as Row[],
  categories: [] as Row[],
  services: [] as unknown[],
}));
const services = () => db.services as Service[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn() },
  category: { findUnique: vi.fn() },
  service: { findMany: vi.fn(), create: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-services-tests-0123456789abcdef';

function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

const decimal = (value: number) => ({ toNumber: () => value });

function makeService(over: Partial<Service> = {}): Service {
  return {
    id: 'service-1',
    providerId: 'profile-1',
    categoryId: 'cat-plumbing',
    title: 'Réparation de fuite',
    description: 'Fuite sous évier.',
    priceMin: decimal(40),
    priceMax: decimal(80),
    durationMin: 60,
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'provider-1', role: 'PROVIDER', name: 'Sami', passwordHash: 'secret' },
    { id: 'provider-2', role: 'PROVIDER', name: 'Nadia', passwordHash: 'secret' },
    { id: 'client-1', role: 'CLIENT', name: 'Amine', passwordHash: 'secret' },
  ];
  db.profiles = [
    { id: 'profile-1', userId: 'provider-1', status: 'APPROVED' },
    { id: 'profile-2', userId: 'provider-2', status: 'APPROVED' },
  ];
  db.categories = [{ id: 'cat-plumbing' }, { id: 'cat-electricity' }];
  db.services = [
    makeService(),
    makeService({ id: 'service-2', providerId: 'profile-2', title: 'Autre prestataire' }),
    makeService({
      id: 'service-0',
      title: 'Chauffe-eau',
      description: '',
      priceMin: null,
      priceMax: null,
      durationMin: null,
    }),
  ];

  for (const mock of [
    prismaMock.providerProfile.findUnique,
    prismaMock.category.findUnique,
    prismaMock.service.findMany,
    prismaMock.service.create,
  ]) {
    mock.mockReset();
  }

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
  prismaMock.providerProfile.findUnique.mockImplementation(async ({ where }) => {
    const found = db.profiles.find((profile) => profile.userId === where.userId);
    return found ? { id: found.id } : null;
  });
  prismaMock.category.findUnique.mockImplementation(async ({ where }) => {
    const found = db.categories.find((category) => category.id === where.id);
    return found ? { id: found.id } : null;
  });
  prismaMock.service.findMany.mockImplementation(async ({ where, select, orderBy }) => {
    expect(orderBy).toBeDefined();
    return services()
      .filter((service) => service.providerId === where.providerId)
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((service) => pick(service as unknown as Row, select));
  });
  prismaMock.service.create.mockImplementation(async ({ data, select }) => {
    const created = {
      id: `service-new-${services().length}`,
      ...data,
      priceMin: data.priceMin === null ? null : decimal(data.priceMin),
      priceMax: data.priceMax === null ? null : decimal(data.priceMax),
    } as Service;
    services().push(created);
    return pick(created as unknown as Row, select);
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

async function get(token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return GET(
    new Request('http://localhost/api/provider/services', { headers: authHeaders(bearer) }),
  );
}

async function post(body: unknown, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return POST(
    new Request('http://localhost/api/provider/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(bearer) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const valid = { categoryId: 'cat-plumbing', title: 'Débouchage canalisation' };

describe('GET /api/provider/services', () => {
  it('lists only the services of the logged-in provider, sorted by title', async () => {
    const response = await get();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      services: [
        {
          id: 'service-0',
          categoryId: 'cat-plumbing',
          title: 'Chauffe-eau',
          description: '',
          priceMin: null,
          priceMax: null,
          durationMin: null,
        },
        {
          id: 'service-1',
          categoryId: 'cat-plumbing',
          title: 'Réparation de fuite',
          description: 'Fuite sous évier.',
          priceMin: 40,
          priceMax: 80,
          durationMin: 60,
        },
      ],
    });
  });

  it('answers an empty list for a provider without services', async () => {
    const response = await get(await tokenOf('provider-2', 'PROVIDER'));
    const { services: list } = await response.json();

    expect(list.map((service: Row) => service.id)).toEqual(['service-2']);
    db.services = [];
    expect(await (await get()).json()).toEqual({ services: [] });
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = db.profiles.filter((profile) => profile.userId !== 'provider-1');

    const response = await get();

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
  });

  it('answers 401 UNAUTHENTICATED without a token, and with a bad token', async () => {
    for (const token of [null, 'not-a-token']) {
      const response = await get(token);
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('answers 403 FORBIDDEN for a client', async () => {
    const response = await get(await tokenOf('client-1', 'CLIENT'));

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
  });
});

describe('POST /api/provider/services', () => {
  it('creates a service for the caller and answers 201 with it', async () => {
    const response = await post({
      ...valid,
      description: '  Débouchage à Radès, déplacement inclus.  ',
      priceMin: 30.5,
      priceMax: 60,
      durationMin: 90,
    });

    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { service } = await response.json();
    expect(service).toMatchObject({
      categoryId: 'cat-plumbing',
      title: 'Débouchage canalisation',
      description: 'Débouchage à Radès, déplacement inclus.',
      priceMin: 30.5,
      priceMax: 60,
      durationMin: 90,
    });
    expect(service.providerId).toBeUndefined();
    expect(services().find((row) => row.id === service.id)?.providerId).toBe('profile-1');
  });

  it('accepts a service with only a title and a category', async () => {
    const response = await post(valid);

    expect(response.status).toBe(201);
    expect((await response.json()).service).toMatchObject({
      description: '',
      priceMin: null,
      priceMax: null,
      durationMin: null,
    });
  });

  it('keeps Arabic and accented text intact', async () => {
    const response = await post({
      categoryId: 'cat-plumbing',
      title: 'إصلاح تسرب المياه',
      description: 'Réparation à l’évier',
    });

    expect((await response.json()).service).toMatchObject({
      title: 'إصلاح تسرب المياه',
      description: 'Réparation à l’évier',
    });
  });

  it('never takes the provider from the body', async () => {
    const response = await post({ ...valid, providerId: 'profile-2', userId: 'provider-2' });

    expect(response.status).toBe(201);
    const data = prismaMock.service.create.mock.calls[0][0].data;
    expect(data.providerId).toBe('profile-1');
    expect(Object.keys(data)).not.toContain('userId');
  });

  it('answers 400 VALIDATION_ERROR for an unknown category, not a 500', async () => {
    const response = await post({ ...valid, categoryId: 'cat-unknown' });

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields)).toEqual(['categoryId']);
    expect(prismaMock.service.create).not.toHaveBeenCalled();
  });

  it('answers 400 VALIDATION_ERROR for bad data, and creates nothing', async () => {
    const before = services().length;
    const response = await post({
      categoryId: '',
      title: 'ab',
      priceMin: 90,
      priceMax: 10,
      durationMin: -5,
    });

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields).sort()).toEqual([
      'categoryId',
      'durationMin',
      'priceMax',
      'title',
    ]);
    expect(services()).toHaveLength(before);
  });

  it('answers 400 for a body that is not a JSON object', async () => {
    for (const body of ['not json', '[]', '"text"']) {
      const response = await post(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = db.profiles.filter((profile) => profile.userId !== 'provider-1');

    expect((await post(valid)).status).toBe(404);
  });

  it('answers 401 without a token and 403 for a client, and creates nothing', async () => {
    expect((await post(valid, null)).status).toBe(401);
    const forbidden = await post(valid, await tokenOf('client-1', 'CLIENT'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe('FORBIDDEN');
    expect(prismaMock.service.create).not.toHaveBeenCalled();
  });
});
