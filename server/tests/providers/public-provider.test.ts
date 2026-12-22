import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/route';
import { listedWhere } from '@/lib/search/listed';
import { firstName, LATEST_REVIEWS } from '@/lib/search/provider';
import { searchProviders } from '@/lib/search/query';

// No database: Prisma is replaced by a fake that applies the listing rule (`status` and "at least
// one service") it receives in `where`, so the tests check that the route really asks for it.
type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({ providers: [] as Row[], reviews: [] as Row[] }));

const prismaMock = vi.hoisted(() => ({
  providerProfile: { findFirst: vi.fn(), findMany: vi.fn() },
  review: { findMany: vi.fn(), groupBy: vi.fn() },
  jobPhoto: { findMany: vi.fn() },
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
    user: {
      name: 'Sami Trabelsi',
      avatarUrl: 'https://cdn.test/avatars/sami.jpg',
      email: 'provider@proxiservice.tn',
      passwordHash: 'secret',
    },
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

function makeReview(
  id: string,
  rating: number,
  createdAt: string,
  name: string,
  providerId = 'profile-1',
): Row {
  return {
    id,
    providerId,
    rating,
    comment: `Commentaire ${id}`,
    createdAt,
    client: { name, email: 'client@proxiservice.tn' },
  };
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
  // No job photo unless a test adds some (tests/job-photos/ covers the portfolio).
  prismaMock.jobPhoto.findMany.mockReset().mockResolvedValue([]);
  db.providers = [
    makeProvider(),
    makeProvider({ id: 'pending', status: 'PENDING' }),
    makeProvider({ id: 'suspended', status: 'SUSPENDED' }),
    makeProvider({ id: 'no-service', services: [] }),
  ];
  db.reviews = [
    makeReview('r1', 5, '2026-12-01T10:00:00Z', 'Leila Ben Salah'),
    makeReview('r2', 4, '2026-12-05T10:00:00Z', 'Karim'),
    makeReview('r3', 5, '2026-12-03T10:00:00Z', '  Amel   Jaziri '),
    makeReview('other', 1, '2026-12-09T10:00:00Z', 'Someone', 'profile-2'),
  ];
  prismaMock.review.findMany.mockReset().mockImplementation(async ({ where, orderBy, take }) => {
    expect(orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    return db.reviews
      .filter((row) => row.providerId === where.providerId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, take)
      .map((row) => ({ ...row, createdAt: new Date(row.createdAt as string) }));
  });
  prismaMock.review.groupBy.mockReset().mockImplementation(async ({ where }) => {
    const counts = new Map<number, number>();
    for (const row of db.reviews.filter((review) => review.providerId === where.providerId)) {
      counts.set(row.rating as number, (counts.get(row.rating as number) ?? 0) + 1);
    }
    return [...counts].map(([rating, all]) => ({ rating, _count: { _all: all } }));
  });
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
      avatarUrl: 'https://cdn.test/avatars/sami.jpg',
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
      ratingBreakdown: [
        { stars: 5, count: 2 },
        { stars: 4, count: 1 },
        { stars: 3, count: 0 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
      ],
      portfolio: [],
      reviews: [
        {
          id: 'r2',
          rating: 4,
          comment: 'Commentaire r2',
          authorName: 'Karim',
          createdAt: '2026-12-05T10:00:00.000Z',
        },
        {
          id: 'r3',
          rating: 5,
          comment: 'Commentaire r3',
          authorName: 'Amel',
          createdAt: '2026-12-03T10:00:00.000Z',
        },
        {
          id: 'r1',
          rating: 5,
          comment: 'Commentaire r1',
          authorName: 'Leila',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    });
  });

  it('reads the photo with the name of the account, and sends null without a photo', async () => {
    expect(prismaMock.providerProfile.findFirst.mock.calls).toHaveLength(0);
    await call('profile-1');
    expect(prismaMock.providerProfile.findFirst.mock.calls[0][0].select.user).toEqual({
      select: { name: true, avatarUrl: true },
    });

    db.providers[0] = makeProvider({ user: { name: 'Sami Trabelsi', avatarUrl: null } });
    expect((await (await call('profile-1')).json()).avatarUrl).toBeNull();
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

describe('the reviews of the public page', () => {
  it('sends only the first name of the author, never the full name or the email', async () => {
    const text = JSON.stringify(await (await call('profile-1')).json());

    expect(text).not.toContain('Ben Salah');
    expect(text).not.toContain('Jaziri');
    expect(text).not.toContain('client@proxiservice.tn');
  });

  it('only reads the reviews of this provider', async () => {
    await call('profile-1');

    expect(prismaMock.review.findMany.mock.calls[0][0].where).toEqual({ providerId: 'profile-1' });
    expect(prismaMock.review.groupBy.mock.calls[0][0].where).toEqual({ providerId: 'profile-1' });
    expect(prismaMock.review.findMany.mock.calls[0][0].take).toBe(LATEST_REVIEWS);
  });

  it('keeps only the latest reviews, but counts every review in the breakdown', async () => {
    db.reviews = Array.from({ length: 12 }, (_unused, index) =>
      makeReview(
        `r${index}`,
        index < 3 ? 1 : 5,
        `2026-11-${String(index + 1).padStart(2, '0')}T10:00:00Z`,
        'Nour',
      ),
    );

    const body = await (await call('profile-1')).json();

    expect(body.reviews).toHaveLength(LATEST_REVIEWS);
    expect(body.reviews[0].id).toBe('r11');
    expect(body.ratingBreakdown).toEqual([
      { stars: 5, count: 9 },
      { stars: 4, count: 0 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 3 },
    ]);
  });

  it('answers an empty list and zero bars for a provider without review', async () => {
    db.reviews = [];

    const body = await (await call('profile-1')).json();

    expect(body.reviews).toEqual([]);
    expect(body.ratingBreakdown.map((bar: { count: number }) => bar.count)).toEqual([
      0, 0, 0, 0, 0,
    ]);
  });

  it('shows in "portfolio" only the job photos the provider made public', async () => {
    const photos = [
      { id: 'public-1', isPublic: true, providerId: 'profile-1' },
      { id: 'private-1', isPublic: false, providerId: 'profile-1' },
      { id: 'public-other', isPublic: true, providerId: 'profile-2' },
    ].map((photo) => ({
      ...photo,
      url: `http://localhost/api/uploads/jobs/${photo.id}.jpg`,
      kind: 'AFTER',
      createdAt: new Date('2026-12-20T10:00:00Z'),
    }));
    prismaMock.jobPhoto.findMany.mockImplementation(
      async ({ where }: { where: { isPublic: boolean; booking: { providerId: string } } }) =>
        photos.filter(
          (photo) =>
            photo.isPublic === where.isPublic && photo.providerId === where.booking.providerId,
        ),
    );

    const body = await (await call('profile-1')).json();

    expect(body.portfolio).toEqual([
      {
        id: 'public-1',
        url: 'http://localhost/api/uploads/jobs/public-1.jpg',
        kind: 'AFTER',
        createdAt: '2026-12-20T10:00:00.000Z',
      },
    ]);
    // Asked with isPublic: true, and nothing that would tell who the client is.
    const query = prismaMock.jobPhoto.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ isPublic: true, booking: { providerId: 'profile-1' } });
    expect(Object.keys(query.select)).toEqual(['id', 'url', 'kind', 'createdAt']);
  });

  it('does not read any review for a provider that is not listed', async () => {
    expect((await call('pending')).status).toBe(404);

    expect(prismaMock.review.findMany).not.toHaveBeenCalled();
  });
});

describe('firstName', () => {
  it('keeps the first word only', () => {
    expect(firstName('Leila Ben Salah')).toBe('Leila');
    expect(firstName('  Amel   Jaziri ')).toBe('Amel');
    expect(firstName('Karim')).toBe('Karim');
    expect(firstName('')).toBe('');
  });
});

describe('the search uses the same listing rule', () => {
  it('lists only APPROVED providers with a service', async () => {
    const page = await searchProviders({});

    expect(page.items.map((item) => item.id)).toEqual(['profile-1']);
    expect(prismaMock.providerProfile.findMany.mock.calls[0][0].where).toMatchObject(listedWhere);
  });
});
