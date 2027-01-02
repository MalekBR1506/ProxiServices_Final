import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Prisma } from '@/app/generated/prisma/client';
import { GET, PUT } from '@/app/api/provider/profile/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory users, provider profiles and
// categories. The fake applies the `where`, the `select` and the `data` it receives, and it REFUSES a
// write to a field that a provider must never change (status, rating, userId), so the tests check what
// the route really asks the database for.
type Row = Record<string, unknown>;
type Profile = {
  id: string;
  userId: string;
  bio: string;
  phone: string;
  area: string | null;
  governorate: string | null;
  latitude: number | null;
  longitude: number | null;
  serviceArea: unknown;
  ratingAvg: number;
  ratingCount: number;
  status: string;
  categoryIds: string[];
};

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as unknown[],
  categories: [] as Row[],
}));

const profiles = () => db.profiles as Profile[];

// A fake of `select`: keeps only the fields asked for, also inside the relations.
function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key]) => [key, row[key]]),
  );
}

function shape(profile: Profile, select: Record<string, unknown>): Row {
  const user = db.users.find((candidate) => candidate.id === profile.userId) as Row;
  const categories = profile.categoryIds
    .map((id) => db.categories.find((category) => category.id === id) as Row)
    .sort((a, b) => String(a.nameFr).localeCompare(String(b.nameFr)));
  const result: Row = {};
  for (const [key, picked] of Object.entries(select)) {
    if (!picked) continue;
    if (key === 'user') {
      result.user = pick(user, (picked as { select: Record<string, unknown> }).select);
    } else if (key === 'categories') {
      const nested = (picked as { select: Record<string, unknown> }).select;
      result.categories = categories.map((category) => pick(category, nested));
    } else {
      result[key] = (profile as unknown as Row)[key];
    }
  }
  return result;
}

// The fields of the profile that the route may write: anything else makes the fake throw.
const WRITABLE = [
  'bio',
  'area',
  'governorate',
  'latitude',
  'longitude',
  'serviceArea',
  'phone',
  'user',
  'categories',
];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn(), update: vi.fn() },
  category: { findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-provider-profile-tests-0123456789abcdef';

function makeProfile(over: Partial<Profile> = {}): Profile {
  return {
    id: 'profile-1',
    userId: 'provider-1',
    bio: 'Plombier depuis 10 ans.',
    phone: '+21698765432',
    area: 'Ben Arous',
    governorate: 'BEN_AROUS',
    latitude: 36.7517,
    longitude: 10.2245,
    serviceArea: null,
    ratingAvg: 4.8,
    ratingCount: 12,
    status: 'APPROVED',
    categoryIds: ['cat-plumbing'],
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    {
      id: 'provider-1',
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      role: 'PROVIDER',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      passwordHash: 'must-never-leave-the-server',
    },
    {
      id: 'provider-2',
      name: 'Nadia Ben Ali',
      email: 'nadia@proxiservice.tn',
      phone: '+21620000004',
      role: 'PROVIDER',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      passwordHash: 'must-never-leave-the-server',
    },
    {
      id: 'client-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      passwordHash: 'must-never-leave-the-server',
    },
  ];
  db.profiles = [
    makeProfile(),
    makeProfile({
      id: 'profile-2',
      userId: 'provider-2',
      bio: 'Électricienne.',
      phone: '+21620000004',
      area: 'La Marsa',
      governorate: 'TUNIS',
      categoryIds: ['cat-electricity'],
    }),
  ];
  db.categories = [
    {
      id: 'cat-plumbing',
      slug: 'plumbing',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'droplet',
    },
    {
      id: 'cat-electricity',
      slug: 'electricity',
      nameFr: 'Électricité',
      nameAr: 'كهرباء',
      nameEn: 'Electricity',
      icon: 'zap',
    },
    {
      id: 'cat-heating',
      slug: 'heating',
      nameFr: 'Chauffage',
      nameAr: 'تدفئة',
      nameEn: 'Heating',
      icon: 'flame',
    },
  ];

  for (const mock of [
    prismaMock.providerProfile.findUnique,
    prismaMock.providerProfile.update,
    prismaMock.category.findMany,
  ]) {
    mock.mockReset();
  }

  // The guard: finds the user by id and returns the fields asked for (the provider status too).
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

  prismaMock.providerProfile.findUnique.mockImplementation(async ({ where, select }) => {
    const found = profiles().find(
      (profile) =>
        (where.userId === undefined || profile.userId === where.userId) &&
        (where.id === undefined || profile.id === where.id),
    );
    return found ? shape(found, select) : null;
  });

  prismaMock.category.findMany.mockImplementation(async ({ where }) =>
    db.categories.filter((category) => (where.id.in as string[]).includes(category.id as string)),
  );

  prismaMock.providerProfile.update.mockImplementation(async ({ where, data, select }) => {
    const forbidden = Object.keys(data).filter((key) => !WRITABLE.includes(key));
    if (forbidden.length > 0) throw new Error(`a forbidden field was written: ${forbidden}`);
    const profile = profiles().find((candidate) => candidate.id === where.id) as Profile;
    for (const key of ['bio', 'area', 'governorate', 'latitude', 'longitude', 'phone'] as const) {
      if (key in data) (profile as unknown as Row)[key] = data[key];
    }
    // Prisma.DbNull is SQL NULL in the real database: the fake stores null.
    if ('serviceArea' in data) {
      profile.serviceArea = data.serviceArea === Prisma.DbNull ? null : data.serviceArea;
    }
    if (data.user) {
      const user = db.users.find((candidate) => candidate.id === profile.userId) as Row;
      user.phone = data.user.update.phone;
    }
    if (data.categories) {
      profile.categoryIds = (data.categories.set as { id: string }[]).map(({ id }) => id);
    }
    return shape(profile, select);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const providerToken = () => tokenOf('provider-1', 'PROVIDER');

function authHeaders(token: string | null): Record<string, string> {
  return token === null ? {} : { Authorization: `Bearer ${token}` };
}

async function get(token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return GET(
    new Request('http://localhost/api/provider/profile', { headers: authHeaders(bearer) }),
  );
}

async function put(body: unknown, token?: string | null): Promise<Response> {
  const bearer = token === undefined ? await providerToken() : token;
  return PUT(
    new Request('http://localhost/api/provider/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders(bearer) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const profileOf = (id: string) => profiles().find((profile) => profile.id === id) as Profile;
const userOf = (id: string) => db.users.find((user) => user.id === id) as Row;

describe('GET /api/provider/profile', () => {
  it('returns the profile of the logged-in provider with its categories', async () => {
    const response = await get();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      profile: {
        id: 'profile-1',
        name: 'Sami Trabelsi',
        email: 'provider@proxiservice.tn',
        phone: '+21698765432',
        governorate: 'BEN_AROUS',
        area: 'Ben Arous',
        delegation: 'Ben Arous',
        bio: 'Plombier depuis 10 ans.',
        latitude: 36.7517,
        longitude: 10.2245,
        serviceArea: null,
        ratingAvg: 4.8,
        ratingCount: 12,
        status: 'APPROVED',
        categories: [
          {
            id: 'cat-plumbing',
            slug: 'plumbing',
            nameFr: 'Plomberie',
            nameAr: 'سباكة',
            nameEn: 'Plumbing',
            icon: 'droplet',
          },
        ],
      },
    });
  });

  it('returns the profile of the caller and never the one of another provider', async () => {
    const response = await get(await tokenOf('provider-2', 'PROVIDER'));

    expect((await response.json()).profile.id).toBe('profile-2');
  });

  it('never returns the password hash', async () => {
    const text = JSON.stringify(await (await get()).json());

    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('must-never-leave-the-server');
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = [];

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

  it('answers 403 FORBIDDEN for a client and for an admin', async () => {
    db.users.push({ id: 'admin-1', name: 'Admin', role: 'ADMIN', phone: '+21620123456' });
    for (const token of [await tokenOf('client-1', 'CLIENT'), await tokenOf('admin-1', 'ADMIN')]) {
      const response = await get(token);
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('FORBIDDEN');
    }
  });

  it('answers 401 for a suspended provider', async () => {
    profileOf('profile-1').status = 'SUSPENDED';

    expect((await get()).status).toBe(401);
  });
});

describe('PUT /api/provider/profile: partial update', () => {
  it('changes only the fields that are sent', async () => {
    const response = await put({ bio: 'Nouvelle bio' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { profile } = await response.json();
    expect(profile.bio).toBe('Nouvelle bio');
    // Everything else is as it was.
    expect(profile.delegation).toBe('Ben Arous');
    expect(profile.phone).toBe('+21698765432');
    expect(profile.latitude).toBe(36.7517);
    expect(profile.categories.map((category: Row) => category.id)).toEqual(['cat-plumbing']);
    expect(Object.keys(prismaMock.providerProfile.update.mock.calls[0][0].data)).toEqual(['bio']);
  });

  it('updates every field of the profile at once, and answers with the new profile', async () => {
    const response = await put({
      bio: '  Plombier et chauffagiste.  ',
      phone: '22 123 456',
      delegation: 'La Marsa',
      latitude: 36.8791,
      longitude: 10.3277,
      categoryIds: ['cat-heating', 'cat-plumbing'],
    });

    expect(response.status).toBe(200);
    const { profile } = await response.json();
    expect(profile).toMatchObject({
      bio: 'Plombier et chauffagiste.',
      phone: '+21622123456',
      delegation: 'La Marsa',
      latitude: 36.8791,
      longitude: 10.3277,
    });
    // The old delegation field is stored as the area and its governorate.
    expect(profileOf('profile-1')).toMatchObject({ area: 'La Marsa', governorate: 'TUNIS' });
    // Replaced, not added to, and sorted by French name.
    expect(profile.categories.map((category: Row) => category.id)).toEqual([
      'cat-heating',
      'cat-plumbing',
    ]);
  });

  it('writes the phone on the account and on the profile, so they never disagree', async () => {
    await put({ phone: '+216 22 123 456' });

    expect(profileOf('profile-1').phone).toBe('+21622123456');
    expect(userOf('provider-1').phone).toBe('+21622123456');
  });

  it('does not touch the account when the phone is not sent', async () => {
    await put({ bio: 'Autre bio' });

    expect(prismaMock.providerProfile.update.mock.calls[0][0].data.user).toBeUndefined();
    expect(userOf('provider-1').phone).toBe('+21698765432');
  });

  it('never changes the profile of another provider', async () => {
    await put({ bio: 'Nouvelle bio', delegation: 'Radès' });

    expect(profileOf('profile-2').bio).toBe('Électricienne.');
    expect(profileOf('profile-2').area).toBe('La Marsa');
  });

  it('ignores status, ratingAvg, ratingCount, userId and id: they can never be changed', async () => {
    const response = await put({
      bio: 'ok',
      status: 'APPROVED',
      ratingAvg: 5,
      ratingCount: 999,
      userId: 'provider-2',
      id: 'profile-2',
    });

    expect(response.status).toBe(200);
    const profile = profileOf('profile-1');
    expect(profile).toMatchObject({
      id: 'profile-1',
      userId: 'provider-1',
      ratingAvg: 4.8,
      ratingCount: 12,
      status: 'APPROVED',
    });
    expect(Object.keys(prismaMock.providerProfile.update.mock.calls[0][0].data)).toEqual(['bio']);
  });

  it('does not let a PENDING provider approve itself', async () => {
    profileOf('profile-1').status = 'PENDING';

    const response = await put({ bio: 'ok', status: 'APPROVED' });

    expect(response.status).toBe(200);
    expect(profileOf('profile-1').status).toBe('PENDING');
    expect((await response.json()).profile.status).toBe('PENDING');
  });
});

describe('PUT /api/provider/profile: errors', () => {
  async function expectValidationError(response: Response, fields: string[]) {
    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.error.fields).sort()).toEqual(fields.sort());
    // Nothing was written.
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
  }

  it('answers 400 for a bad phone, a bad delegation and bad coordinates, all at once', async () => {
    await expectValidationError(
      await put({ phone: '123', delegation: 'Paris', latitude: 95, longitude: 10 }),
      ['phone', 'delegation', 'latitude'],
    );
  });

  it('answers 400 for a bio that is too long', async () => {
    await expectValidationError(await put({ bio: 'a'.repeat(501) }), ['bio']);
  });

  it('answers 400 for a latitude without a longitude', async () => {
    await expectValidationError(await put({ latitude: 36.8 }), ['longitude']);
  });

  it('answers 400 for an empty body: at least one field must be sent', async () => {
    await expectValidationError(await put({}), ['body']);
  });

  it('answers 400 for a body that is not valid JSON, or not an object', async () => {
    await expectValidationError(await put('{not json'), ['body']);
    await expectValidationError(await put([1, 2]), ['body']);
    await expectValidationError(await put('null'), ['body']);
  });

  it('answers 400 VALIDATION_ERROR (not 500) when a category does not exist', async () => {
    const response = await put({ categoryIds: ['cat-plumbing', 'cat-does-not-exist'] });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toEqual({ categoryIds: 'Unknown category: cat-does-not-exist' });
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
    expect(profileOf('profile-1').categoryIds).toEqual(['cat-plumbing']);
  });

  it('answers 400 for an empty or repeated list of categories, before asking the database', async () => {
    await expectValidationError(await put({ categoryIds: [] }), ['categoryIds']);
    await expectValidationError(await put({ categoryIds: ['cat-heating', 'cat-heating'] }), [
      'categoryIds',
    ]);
    expect(prismaMock.category.findMany).not.toHaveBeenCalled();
  });

  it('does not write anything when a field is invalid, even if the others are valid', async () => {
    await put({ bio: 'Valide', delegation: 'Paris' });

    expect(profileOf('profile-1').bio).toBe('Plombier depuis 10 ans.');
  });

  it('answers 404 when the provider has no profile yet', async () => {
    db.profiles = [];

    const response = await put({ bio: 'ok' });

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
  });

  it('answers 401 UNAUTHENTICATED without a token, before reading the body', async () => {
    const response = await put('{not json', null);

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
  });

  it('answers 403 FORBIDDEN for a client, and changes nothing', async () => {
    const response = await put({ bio: 'ok' }, await tokenOf('client-1', 'CLIENT'));

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
  });
});

describe('PUT /api/provider/profile: the position, the governorate and the area', () => {
  it('derives the governorate and the area from the position', async () => {
    const response = await put({ latitude: 34.745, longitude: 10.755 });

    expect(response.status).toBe(200);
    expect(profileOf('profile-1')).toMatchObject({
      latitude: 34.745,
      longitude: 10.755,
      governorate: 'SFAX',
      area: 'Sfax',
    });
    const { profile } = await response.json();
    expect(profile).toMatchObject({ governorate: 'SFAX', area: 'Sfax', delegation: 'Sfax' });
  });

  it('gives the delegation as the area in Greater Tunis', async () => {
    await put({ latitude: 36.8791, longitude: 10.3277 });

    expect(profileOf('profile-1')).toMatchObject({ governorate: 'TUNIS', area: 'La Marsa' });
  });

  it('uses the position, not the old delegation, when both are sent', async () => {
    await put({ delegation: 'La Marsa', latitude: 33.885, longitude: 10.095 });

    expect(profileOf('profile-1')).toMatchObject({ governorate: 'GABES', area: 'Gabès' });
  });

  it('moves the pin to the centre of the delegation when only the old delegation is sent', async () => {
    await put({ delegation: 'La Marsa' });

    expect(profileOf('profile-1')).toMatchObject({
      governorate: 'TUNIS',
      area: 'La Marsa',
      latitude: 36.8791,
      longitude: 10.3277,
    });
  });

  it('never takes a governorate or an area from the body', async () => {
    await put({ bio: 'ok', governorate: 'SFAX', area: 'Sfax' });

    expect(profileOf('profile-1')).toMatchObject({ governorate: 'BEN_AROUS', area: 'Ben Arous' });
    expect(Object.keys(prismaMock.providerProfile.update.mock.calls[0][0].data)).toEqual(['bio']);
  });

  it.each([
    ['Paris', 48.8566, 2.3522],
    ['Lampedusa', 35.5, 12.6],
    ['the point 0, 0', 0, 0],
  ])(
    'answers 400 OUTSIDE_TUNISIA for %s, and changes nothing',
    async (_name, latitude, longitude) => {
      const response = await put({ bio: 'Nouvelle bio', latitude, longitude });

      expect(response.status).toBe(400);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toEqual({
        error: { code: 'OUTSIDE_TUNISIA', message: 'This position is outside Tunisia.' },
      });
      expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
      expect(profileOf('profile-1').bio).toBe('Plombier depuis 10 ans.');
    },
  );

  it('checks the coordinates first: a latitude of 95 is a VALIDATION_ERROR, not OUTSIDE_TUNISIA', async () => {
    const response = await put({ latitude: 95, longitude: 10 });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /api/provider/profile: the service area (R15)', () => {
  const CIRCLE = { type: 'circle', center: [10.18, 36.8], radiusKm: 12 };
  // A square around Tunis, closed (the last point is the first).
  const SQUARE = {
    type: 'Polygon',
    coordinates: [
      [
        [10.1, 36.75],
        [10.3, 36.75],
        [10.3, 36.9],
        [10.1, 36.9],
        [10.1, 36.75],
      ],
    ],
  };
  const polygon = (ring: number[][]) => ({ type: 'Polygon', coordinates: [ring] });

  it('saves a circle and gives it back, on PUT and on GET', async () => {
    const response = await put({ serviceArea: CIRCLE });

    expect(response.status).toBe(200);
    expect((await response.json()).profile.serviceArea).toEqual(CIRCLE);
    expect(profileOf('profile-1').serviceArea).toEqual(CIRCLE);
    expect((await (await get()).json()).profile.serviceArea).toEqual(CIRCLE);
  });

  it('saves a polygon', async () => {
    const response = await put({ serviceArea: SQUARE });

    expect(response.status).toBe(200);
    expect((await response.json()).profile.serviceArea).toEqual(SQUARE);
  });

  it('removes the area with null (SQL NULL, not the JSON value null)', async () => {
    profileOf('profile-1').serviceArea = CIRCLE;
    const response = await put({ serviceArea: null });

    expect(response.status).toBe(200);
    expect(prismaMock.providerProfile.update.mock.calls[0][0].data.serviceArea).toBe(Prisma.DbNull);
    expect((await response.json()).profile.serviceArea).toBeNull();
  });

  it('does not touch the area when it is not sent', async () => {
    profileOf('profile-1').serviceArea = CIRCLE;
    await put({ bio: 'Nouvelle bio' });

    expect(Object.keys(prismaMock.providerProfile.update.mock.calls[0][0].data)).toEqual(['bio']);
    expect(profileOf('profile-1').serviceArea).toEqual(CIRCLE);
  });

  it.each([
    ['a radius under 5 km', { ...CIRCLE, radiusKm: 4.9 }],
    ['a radius over 50 km', { ...CIRCLE, radiusKm: 50.1 }],
    ['a radius that is not a number', { ...CIRCLE, radiusKm: '12' }],
    ['a centre with one number', { ...CIRCLE, center: [10.18] }],
    ['a centre with a latitude of 95', { ...CIRCLE, center: [10.18, 95] }],
    ['an unknown type', { type: 'square', center: [10.18, 36.8], radiusKm: 12 }],
    ['an unknown key', { ...CIRCLE, color: 'red' }],
    ['a text', 'Tunis'],
    ['two rings', { type: 'Polygon', coordinates: [SQUARE.coordinates[0], SQUARE.coordinates[0]] }],
    [
      'a ring that is not closed',
      polygon([
        [10.1, 36.75],
        [10.3, 36.75],
        [10.3, 36.9],
      ]),
    ],
    [
      'only two points',
      polygon([
        [10.1, 36.75],
        [10.3, 36.75],
        [10.1, 36.75],
      ]),
    ],
    [
      'points on one line',
      polygon([
        [10.1, 36.7],
        [10.2, 36.8],
        [10.3, 36.9],
        [10.1, 36.7],
      ]),
    ],
    [
      'a point that appears twice',
      polygon([
        [10.1, 36.75],
        [10.3, 36.75],
        [10.3, 36.75],
        [10.1, 36.9],
        [10.1, 36.75],
      ]),
    ],
    [
      'sides that cross (a bow tie)',
      polygon([
        [10.1, 36.75],
        [10.3, 36.9],
        [10.3, 36.75],
        [10.1, 36.9],
        [10.1, 36.75],
      ]),
    ],
    [
      'more than 50 points',
      polygon([
        ...Array.from({ length: 51 }, (_, i) => [
          10.2 + 0.1 * Math.cos((2 * Math.PI * i) / 51),
          36.8 + 0.1 * Math.sin((2 * Math.PI * i) / 51),
        ]),
        [10.3, 36.8],
      ]),
    ],
  ])('answers 400 VALIDATION_ERROR for %s, and changes nothing', async (_name, serviceArea) => {
    const response = await put({ serviceArea });

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.error.fields).some((key) => key.startsWith('serviceArea'))).toBe(true);
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
  });

  it('accepts 50 points, the most', async () => {
    const ring = Array.from({ length: 50 }, (_, i) => [
      10.2 + 0.1 * Math.cos((2 * Math.PI * i) / 50),
      36.8 + 0.1 * Math.sin((2 * Math.PI * i) / 50),
    ]);
    const response = await put({ serviceArea: polygon([...ring, ring[0]]) });

    expect(response.status).toBe(200);
  });

  it.each([
    ['a circle centred in Sicily', { ...CIRCLE, center: [13.36, 38.12] }],
    [
      'a polygon with one corner in Lampedusa',
      polygon([
        [10.1, 36.75],
        [12.6, 35.5],
        [10.1, 36.9],
        [10.1, 36.75],
      ]),
    ],
  ])('answers 400 OUTSIDE_TUNISIA for %s, and changes nothing', async (_name, serviceArea) => {
    const response = await put({ bio: 'Nouvelle bio', serviceArea });

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await response.json()).error.code).toBe('OUTSIDE_TUNISIA');
    expect(prismaMock.providerProfile.update).not.toHaveBeenCalled();
  });

  it('gives no area back when the stored value breaks the rules (a value written by hand)', async () => {
    profileOf('profile-1').serviceArea = { type: 'circle', center: [10.18, 36.8], radiusKm: 500 };

    expect((await (await get()).json()).profile.serviceArea).toBeNull();
  });
});
