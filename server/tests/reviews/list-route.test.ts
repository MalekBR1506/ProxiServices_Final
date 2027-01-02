import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/reviews/route';

// No database: Prisma is replaced by a small fake with in-memory tables of providers and reviews. The
// fake really applies the `where`, the order, `skip` and `take` it receives, so the tests check what
// the route asks the database for and what comes back.
type ProviderRow = { id: string; status: string; ratingAvg: number; ratingCount: number };
type ReviewRow = {
  id: string;
  bookingId: string;
  providerId: string;
  rating: number;
  comment: string;
  createdAt: Date;
  reply: string | null;
  replyAt: Date | null;
  client: { name: string };
};

const { providerFindFirst, reviewFindMany, reviewCount, db } = vi.hoisted(() => ({
  providerFindFirst: vi.fn(),
  reviewFindMany: vi.fn(),
  reviewCount: vi.fn(),
  db: { providers: [] as ProviderRow[], reviews: [] as ReviewRow[] },
}));
vi.mock('@/lib/prisma', () => {
  const tx = {
    providerProfile: { findFirst: providerFindFirst },
    review: { findMany: reviewFindMany, count: reviewCount },
  };
  return {
    prisma: { $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) },
  };
});

function review(n: number, over: Partial<ReviewRow> = {}): ReviewRow {
  return {
    id: `review-${String(n).padStart(3, '0')}`,
    bookingId: `booking-${n}`,
    providerId: 'profile-1',
    rating: 5,
    comment: `Avis numéro ${n}.`,
    // The higher the number, the newer the review.
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
    reply: null,
    replyAt: null,
    client: { name: 'Leila Karoui' },
    ...over,
  };
}

beforeEach(() => {
  db.providers = [
    { id: 'profile-1', status: 'APPROVED', ratingAvg: 4.4, ratingCount: 25 },
    { id: 'profile-2', status: 'APPROVED', ratingAvg: 0, ratingCount: 0 },
    { id: 'profile-pending', status: 'PENDING', ratingAvg: 0, ratingCount: 0 },
    { id: 'profile-suspended', status: 'SUSPENDED', ratingAvg: 3, ratingCount: 1 },
  ];
  db.reviews = Array.from({ length: 25 }, (_, index) => review(index + 1));

  providerFindFirst.mockReset().mockImplementation(async ({ where }) => {
    const row = db.providers.find((p) => p.id === where.id && p.status === where.status);
    return row ? { ratingAvg: row.ratingAvg, ratingCount: row.ratingCount } : null;
  });
  reviewFindMany.mockReset().mockImplementation(async ({ where, orderBy, skip, take }) => {
    return db.reviews
      .filter((item) => item.providerId === where.providerId)
      .sort((a, b) => {
        for (const rule of orderBy as Record<'rating' | 'createdAt' | 'id', 'asc' | 'desc'>[]) {
          const [key, direction] = Object.entries(rule)[0] as [keyof ReviewRow, 'asc' | 'desc'];
          const left = a[key] as number | Date | string;
          const right = b[key] as number | Date | string;
          if (left < right) return direction === 'asc' ? -1 : 1;
          if (left > right) return direction === 'asc' ? 1 : -1;
        }
        return 0;
      })
      .slice(skip, skip + take);
  });
  reviewCount
    .mockReset()
    .mockImplementation(
      async ({ where }) => db.reviews.filter((item) => item.providerId === where.providerId).length,
    );
});

function get(id: string, query = '', headers: Record<string, string> = {}): Promise<Response> {
  return GET(new Request(`http://localhost/api/providers/${id}/reviews${query}`, { headers }), {
    params: Promise.resolve({ id }),
  });
}

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Provider not found.' } };

describe('GET /api/providers/[id]/reviews: the page', () => {
  it('answers 200 with the first 20 reviews, newest first, and the rating of the provider', async () => {
    const response = await get('profile-1');

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
    expect(body.total).toBe(25);
    expect(body.ratingAvg).toBe(4.4);
    expect(body.ratingCount).toBe(25);
    expect(body.items).toHaveLength(20);
    expect(body.items[0].id).toBe('review-025');
    expect(body.items[19].id).toBe('review-006');
  });

  it('gives the review object of the contract', async () => {
    db.reviews = [review(1, { rating: 4, comment: 'Travail rapide et propre.' })];

    const { items } = await (await get('profile-1')).json();

    expect(items).toEqual([
      {
        id: 'review-001',
        bookingId: 'booking-1',
        rating: 4,
        comment: 'Travail rapide et propre.',
        authorName: 'Leila K.',
        photos: [],
        createdAt: '2026-12-01T00:01:00.000Z',
        reply: null,
        replyAt: null,
      },
    ]);
  });

  it('answers the next pages, and an empty page past the end with the right total', async () => {
    const second = await (await get('profile-1', '?page=2')).json();
    expect(second.items.map((item: { id: string }) => item.id)).toEqual([
      'review-005',
      'review-004',
      'review-003',
      'review-002',
      'review-001',
    ]);
    expect(second.page).toBe(2);

    const beyond = await (await get('profile-1', '?page=3')).json();
    expect(beyond).toMatchObject({ items: [], page: 3, total: 25 });
  });

  it('uses the limit that is asked for, from 1 to 50', async () => {
    const ten = await (await get('profile-1', '?limit=10')).json();
    expect(ten.items).toHaveLength(10);
    expect(ten.limit).toBe(10);
    const one = await (await get('profile-1', '?limit=1&page=25')).json();
    expect(one.items.map((item: { id: string }) => item.id)).toEqual(['review-001']);
    const fifty = await (await get('profile-1', '?limit=50')).json();
    expect(fifty.items).toHaveLength(25);
  });

  it('shows every review once across the pages, in order', async () => {
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const body = await (await get('profile-1', `?limit=10&page=${page}`)).json();
      seen.push(...body.items.map((item: { id: string }) => item.id));
    }
    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25);
    expect(seen).toEqual([...seen].sort().reverse());
  });

  it('keeps the order stable when reviews were written at the same moment', async () => {
    const same = new Date('2026-12-02T10:00:00.000Z');
    db.reviews = [1, 2, 3, 4].map((n) => review(n, { createdAt: same }));

    const first = await (await get('profile-1', '?limit=2')).json();
    const second = await (await get('profile-1', '?limit=2&page=2')).json();

    expect([...first.items, ...second.items].map((item) => item.id)).toEqual([
      'review-004',
      'review-003',
      'review-002',
      'review-001',
    ]);
  });

  it('answers an empty list for a provider without a review', async () => {
    const body = await (await get('profile-2')).json();
    expect(body).toEqual({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      ratingAvg: 0,
      ratingCount: 0,
    });
  });

  it('only lists the reviews of this provider', async () => {
    db.reviews.push(review(99, { providerId: 'profile-2' }));
    const body = await (await get('profile-2')).json();
    expect(body.items.map((item: { id: string }) => item.id)).toEqual(['review-099']);
    expect(body.total).toBe(1);
  });
});

describe('GET /api/providers/[id]/reviews: who can call it', () => {
  it('needs no login, and does not care about a token that is not valid', async () => {
    expect((await get('profile-1')).status).toBe(200);
    expect((await get('profile-1', '', { Authorization: 'Bearer not-a-token' })).status).toBe(200);
  });

  it('does not send the email, the phone or the ids of the authors', async () => {
    const text = JSON.stringify(await (await get('profile-1')).json());
    expect(text).not.toContain('@');
    expect(text).not.toContain('+216');
    expect(text).not.toContain('clientId');
    expect(text).not.toContain('Karoui');
  });
});

describe('GET /api/providers/[id]/reviews: 404', () => {
  it.each(['nobody', 'profile-pending', 'profile-suspended'])(
    'answers the same 404 for the provider %s',
    async (id) => {
      const response = await get(id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(NOT_FOUND);
    },
  );

  it('answers 404 for an id that is empty or too long', async () => {
    expect((await get(' ')).status).toBe(404);
    expect((await get('a'.repeat(65))).status).toBe(404);
  });
});

describe('GET /api/providers/[id]/reviews: 400', () => {
  it.each([
    ['?page=0', 'page'],
    ['?page=-1', 'page'],
    ['?page=1.5', 'page'],
    ['?page=abc', 'page'],
    ['?page=', 'page'],
    ['?limit=0', 'limit'],
    ['?limit=51', 'limit'],
    ['?limit=ten', 'limit'],
    ['?limit=2.5', 'limit'],
    ['?sort=', 'sort'],
    ['?sort=oldest', 'sort'],
  ])('answers VALIDATION_ERROR for %s', async (query, field) => {
    const response = await get('profile-1', query);

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields)).toEqual([field]);
    expect(reviewFindMany).not.toHaveBeenCalled();
  });

  it('reports both parameters when both are wrong', async () => {
    const { error } = await (await get('profile-1', '?page=0&limit=99')).json();
    expect(Object.keys(error.fields).sort()).toEqual(['limit', 'page']);
  });

  it('ignores a parameter it does not know', async () => {
    expect((await get('profile-1', '?order=oldest&status=x')).status).toBe(200);
  });

  it('checks the provider before the query: an unknown id with a bad query is still 400', async () => {
    // The query is validated first, as in the other list routes.
    expect((await get('nobody', '?page=0')).status).toBe(400);
  });
});

describe('GET /api/providers/[id]/reviews: sort', () => {
  // Ratings 3, 5, 1, 5: the higher the number of the review, the newer it is.
  beforeEach(() => {
    db.reviews = [3, 5, 1, 5].map((rating, index) => review(index + 1, { rating }));
  });

  const ids = async (query: string) =>
    (await (await get('profile-1', query)).json()).items.map((item: { id: string }) =>
      Number(item.id.slice(-1)),
    );

  it('gives the newest first without `sort`, and with sort=recent', async () => {
    expect(await ids('')).toEqual([4, 3, 2, 1]);
    expect(await ids('?sort=recent')).toEqual([4, 3, 2, 1]);
  });

  it('gives the best or the worst rating first, the newest first among equals', async () => {
    expect(await ids('?sort=best')).toEqual([4, 2, 1, 3]);
    expect(await ids('?sort=worst')).toEqual([3, 1, 4, 2]);
  });

  it('keeps the order from one page to the next', async () => {
    expect(await ids('?sort=best&limit=3')).toEqual([4, 2, 1]);
    expect(await ids('?sort=best&limit=3&page=2')).toEqual([3]);
  });
});
