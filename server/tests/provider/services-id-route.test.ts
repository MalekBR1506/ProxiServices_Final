import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE, PUT } from '@/app/api/provider/services/[id]/route';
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
  service: { findFirst: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

// The fields of a service that the route may write: anything else (the owner!) makes the fake throw.
const WRITABLE = ['categoryId', 'title', 'description', 'priceMin', 'priceMax', 'durationMin'];

const SECRET = 'test-secret-for-provider-service-id-tests-0123456789abcdef';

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
    prismaMock.service.findFirst,
    prismaMock.service.update,
    prismaMock.service.deleteMany,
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
  prismaMock.service.findFirst.mockImplementation(async ({ where, select }) => {
    const found = services().find(
      (service) => service.id === where.id && service.providerId === where.providerId,
    );
    return found ? pick(found as unknown as Row, select) : null;
  });
  prismaMock.service.update.mockImplementation(async ({ where, data, select }) => {
    const forbidden = Object.keys(data).filter((key) => !WRITABLE.includes(key));
    if (forbidden.length > 0) throw new Error(`a forbidden field was written: ${forbidden}`);
    const found = services().find((service) => service.id === where.id) as Service;
    Object.assign(found, {
      ...data,
      priceMin: data.priceMin === null ? null : decimal(data.priceMin),
      priceMax: data.priceMax === null ? null : decimal(data.priceMax),
    });
    return pick(found as unknown as Row, select);
  });
  prismaMock.service.deleteMany.mockImplementation(async ({ where }) => {
    const before = services().length;
    db.services = services().filter(
      (service) => !(service.id === where.id && service.providerId === where.providerId),
    );
    return { count: before - services().length };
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

const URL = 'http://localhost/api/provider/services/service-1';
const context = (id: string) => ({ params: Promise.resolve({ id }) });

async function put(body: unknown, token?: string | null, id = 'service-1'): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return PUT(
    new Request(URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders(bearer) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    context(id),
  );
}

async function del(token?: string | null, id = 'service-1'): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return DELETE(new Request(URL, { method: 'DELETE', headers: authHeaders(bearer) }), context(id));
}

const serviceOf = (id: string) => services().find((service) => service.id === id);
const valid = { categoryId: 'cat-electricity', title: 'Installation de prise' };

describe('PUT /api/provider/services/{id}', () => {
  it('updates the service of the caller and answers 200 with it', async () => {
    const response = await put({
      ...valid,
      description: '  Prise murale, pose comprise.  ',
      priceMin: 20,
      priceMax: 35.5,
      durationMin: 45,
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      service: {
        id: 'service-1',
        categoryId: 'cat-electricity',
        title: 'Installation de prise',
        description: 'Prise murale, pose comprise.',
        priceMin: 20,
        priceMax: 35.5,
        durationMin: 45,
      },
    });
  });

  it('replaces the whole service: what is not sent becomes empty', async () => {
    const response = await put(valid);

    expect((await response.json()).service).toMatchObject({
      description: '',
      priceMin: null,
      priceMax: null,
      durationMin: null,
    });
  });

  it('never changes the owner, even if a providerId is sent', async () => {
    const response = await put({ ...valid, providerId: 'profile-2', id: 'service-2' });

    expect(response.status).toBe(200);
    expect(serviceOf('service-1')?.providerId).toBe('profile-1');
    expect(Object.keys(prismaMock.service.update.mock.calls[0][0].data)).not.toContain(
      'providerId',
    );
  });

  it('answers 404 NOT_FOUND for the service of another provider, and does not change it', async () => {
    const before = JSON.stringify(serviceOf('service-2'));

    const response = await put(valid, undefined, 'service-2');

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(JSON.stringify(serviceOf('service-2'))).toBe(before);
    expect(prismaMock.service.update).not.toHaveBeenCalled();
  });

  it('answers the same 404 for an id that does not exist, and for a bad id', async () => {
    const other = await (await put(valid, undefined, 'service-2')).json();
    for (const id of ['does-not-exist', '', 'x'.repeat(65)]) {
      const response = await put(valid, undefined, id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(other);
    }
  });

  it('answers 400 VALIDATION_ERROR for an unknown category, not a 500', async () => {
    const response = await put({ ...valid, categoryId: 'cat-unknown' });

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields)).toEqual(['categoryId']);
    expect(prismaMock.service.update).not.toHaveBeenCalled();
  });

  it('answers 400 VALIDATION_ERROR for bad data, and changes nothing', async () => {
    const before = JSON.stringify(serviceOf('service-1'));

    const response = await put({ categoryId: 'cat-plumbing', title: 'ab', priceMin: -1 });

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields).sort()).toEqual(['priceMin', 'title']);
    expect(JSON.stringify(serviceOf('service-1'))).toBe(before);
  });

  it('answers 400 for a body that is not a JSON object', async () => {
    for (const body of ['not json', '[]']) {
      const response = await put(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = db.profiles.filter((profile) => profile.userId !== 'provider-1');

    expect((await put(valid)).status).toBe(404);
  });

  it('answers 401 without a token and 403 for a client, and changes nothing', async () => {
    expect((await put(valid, null)).status).toBe(401);
    const forbidden = await put(valid, await tokenOf('client-1', 'CLIENT'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe('FORBIDDEN');
    expect(prismaMock.service.update).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/provider/services/{id}', () => {
  it('deletes the service of the caller and answers 200 with the deleted service', async () => {
    const response = await del();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await response.json()).service).toMatchObject({
      id: 'service-1',
      title: 'Réparation de fuite',
      priceMin: 40,
    });
    expect(serviceOf('service-1')).toBeUndefined();
    // The other services are untouched.
    expect(serviceOf('service-0')).toBeDefined();
    expect(serviceOf('service-2')).toBeDefined();
  });

  it('answers 404 the second time', async () => {
    await del();

    const response = await del();

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
  });

  it('answers 404 NOT_FOUND for the service of another provider, and does not delete it', async () => {
    const response = await del(undefined, 'service-2');

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(serviceOf('service-2')).toBeDefined();
    expect(prismaMock.service.deleteMany).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that does not exist, and for a bad id', async () => {
    for (const id of ['does-not-exist', '', 'x'.repeat(65)]) {
      expect((await del(undefined, id)).status).toBe(404);
    }
  });

  it('puts the owner in the delete too, so it can never remove another provider’s service', async () => {
    await del();

    expect(prismaMock.service.deleteMany.mock.calls[0][0].where).toEqual({
      id: 'service-1',
      providerId: 'profile-1',
    });
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = db.profiles.filter((profile) => profile.userId !== 'provider-1');

    expect((await del()).status).toBe(404);
  });

  it('answers 401 without a token and 403 for a client, and deletes nothing', async () => {
    expect((await del(null)).status).toBe(401);
    const forbidden = await del(await tokenOf('client-1', 'CLIENT'));
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe('FORBIDDEN');
    expect(serviceOf('service-1')).toBeDefined();
  });
});
