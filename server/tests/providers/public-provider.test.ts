import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/route';
import { listedWhere } from '@/lib/search/listed';
import { searchProviders } from '@/lib/search/query';

// No database: Prisma is replaced by a fake that applies the listing rule (`status` and "at least
// one service") it receives in `where`, so the tests check that the route really asks for it.
type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({ providers: [] as Row[] }));

const prismaMock = vi.hoisted(() => ({
  providerProfile: { findFirst: vi.fn(), findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const decimal = (value: number) => ({ toNumber: () => value });

function makeProvider(over: Row = {}): Row {
  return {
    id: 'profile-1',
    status: 'APPROVED',
    bio: 'Plombier depuis 10 ans.',
    phone: '+21698765432',
    delegation: 'Ben Arous',
    latitude: 36.7517,
    longitude: 10.2245,
    ratingAvg: 4.67,
    ratingCount: 3,
    user: { name: 'Sami Trabelsi', email: 'provider@proxiservice.tn', passwordHash: 'secret' },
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
        id: 'service-1',
        title: 'Réparation de fuite',
        description: 'Fuite sous évier, joint ou robinet.',
        priceMin: decimal(40),
        priceMax: decimal(80),
        durationMin: 60,
      },
    ],
    ...over,
  };
}

// A fake of `select`: keeps only the fields asked for, also inside the relations.
function pick(row: Row, select: Record<string, unknown>): Row {
  return Object.fromEntries(
    Object.entries(select)
      .filter(([, picked]) => picked)
      .map(([key, picked]) => {
        const value = row[key];
        const nested = (picked as { select?: Record<string, unknown> }).select;
        if (nested === undefined) return [key, value];
        return [
          key,
          Array.isArray(value)
            ? value.map((item) => pick(item as Row, nested))
            : pick(value as Row, nested),
        ];
      }),
  );
}

function matches(row: Row, where: Row): boolean {
  if (where.id !== undefined && row.id !== where.id) return false;
  if (where.status !== undefined && row.status !== where.status) return false;
  if (where.services !== undefined && (row.services as unknown[]).length === 0) return false;
  return true;
}

const call = (id: string) => GET(new Request(`http://localhost/api/providers/${id}`), context(id));
const context = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  db.providers = [
    makeProvider(),
    makeProvider({ id: 'pending', status: 'PENDING' }),
    makeProvider({ id: 'suspended', status: 'SUSPENDED' }),
    makeProvider({ id: 'no-service', services: [] }),
  ];
  prismaMock.providerProfile.findFirst.mockReset().mockImplementation(async ({ where, select }) => {
    const found = db.providers.find((row) => matches(row, where));
    return found ? pick(found, select) : null;
  });
  prismaMock.providerProfile.findMany
    .mockReset()
    .mockImplementation(async ({ where, select }) =>
      db.providers.filter((row) => matches(row, where)).map((row) => pick(row, select)),
    );
});

describe('GET /api/providers/{id} (public)', () => {
  it('answers 200 with the profile, categories, services and rating, without any login', async () => {
    const response = await call('profile-1');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: 'profile-1',
      name: 'Sami Trabelsi',
      bio: 'Plombier depuis 10 ans.',
      delegation: 'Ben Arous',
      latitude: 36.7517,
      longitude: 10.2245,
      ratingAvg: 4.67,
      ratingCount: 3,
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
          id: 'service-1',
          title: 'Réparation de fuite',
          description: 'Fuite sous évier, joint ou robinet.',
          priceMin: 40,
          priceMax: 80,
          durationMin: 60,
        },
      ],
    });
  });

  it('never returns the phone, the email or the password hash', async () => {
    const text = JSON.stringify(await (await call('profile-1')).json());

    for (const secret of ['+21698765432', 'provider@proxiservice.tn', 'secret']) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('phone');
    expect(text).not.toContain('email');
  });

  it('answers 404 NOT_FOUND for a PENDING and for a SUSPENDED provider', async () => {
    for (const id of ['pending', 'suspended']) {
      const response = await call(id);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
  });

  it('answers 404 NOT_FOUND for a provider without any service', async () => {
    expect((await call('no-service')).status).toBe(404);
  });

  it('answers the same 404 for an unknown id and for a bad id', async () => {
    const hidden = await (await call('pending')).json();
    for (const id of ['does-not-exist', 'x'.repeat(65)]) {
      const response = await call(id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(hidden);
    }
  });

  it('asks the database for the listing rule: APPROVED with at least one service', async () => {
    await call('profile-1');

    expect(prismaMock.providerProfile.findFirst.mock.calls[0][0].where).toEqual({
      id: 'profile-1',
      ...listedWhere,
    });
    expect(listedWhere).toEqual({ status: 'APPROVED', services: { some: {} } });
  });
});

describe('the services of the public page', () => {
  it('reads the description of each service, and the search list does not', async () => {
    await call('profile-1');
    await searchProviders({});

    const page = prismaMock.providerProfile.findFirst.mock.calls[0][0].select.services.select;
    const list = prismaMock.providerProfile.findMany.mock.calls[0][0].select.services.select;
    expect(page.description).toBe(true);
    expect(list.description).toBeUndefined();
  });

  it('keeps each description with its own service, sorted by title', async () => {
    db.providers[0].services = [
      {
        id: 's1',
        title: 'A',
        description: 'Première',
        priceMin: null,
        priceMax: null,
        durationMin: null,
      },
      {
        id: 's2',
        title: 'B',
        description: '',
        priceMin: decimal(10),
        priceMax: decimal(10),
        durationMin: 30,
      },
    ];

    const { services } = await (await call('profile-1')).json();

    expect(services).toEqual([
      {
        id: 's1',
        title: 'A',
        description: 'Première',
        priceMin: null,
        priceMax: null,
        durationMin: null,
      },
      { id: 's2', title: 'B', description: '', priceMin: 10, priceMax: 10, durationMin: 30 },
    ]);
  });
});

describe('the search uses the same listing rule', () => {
  it('lists only APPROVED providers with a service', async () => {
    const page = await searchProviders({});

    expect(page.items.map((item) => item.id)).toEqual(['profile-1']);
    expect(prismaMock.providerProfile.findMany.mock.calls[0][0].where).toMatchObject(listedWhere);
  });
});
