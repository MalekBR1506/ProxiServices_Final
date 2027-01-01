import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/bookings/[id]/review/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory tables of users, bookings and
// reviews. The fake applies the `where` it receives (the id and the owner), so the tests check what
// the route asks the database for and what comes back.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = { id: string; name: string; phone: string; role: Role };
type BookingRow = { id: string; status: string; clientId: string; providerId: string };
type ReviewRow = {
  id: string;
  bookingId: string;
  clientId: string;
  providerId: string;
  rating: number;
  comment: string;
  createdAt: Date;
  reply: string | null;
  replyAt: Date | null;
};

type ProviderRow = { id: string; ratingAvg: number; ratingCount: number };

const {
  findUnique,
  bookingFindFirst,
  reviewCreate,
  reviewAggregate,
  providerUpdate,
  queryRaw,
  notificationCreate,
  transactionOptions,
  db,
} = vi.hoisted(() => ({
  findUnique: vi.fn(),
  bookingFindFirst: vi.fn(),
  reviewCreate: vi.fn(),
  reviewAggregate: vi.fn(),
  providerUpdate: vi.fn(),
  queryRaw: vi.fn(),
  notificationCreate: vi.fn(),
  transactionOptions: vi.fn(),
  db: {
    users: [] as UserRow[],
    bookings: [] as BookingRow[],
    reviews: [] as ReviewRow[],
    providers: [] as ProviderRow[],
    notifications: [] as unknown[],
  },
}));
vi.mock('@/lib/prisma', () => {
  const tx = {
    booking: { findFirst: bookingFindFirst },
    review: { create: reviewCreate, aggregate: reviewAggregate },
    providerProfile: { update: providerUpdate },
    notification: { create: notificationCreate },
    $queryRaw: queryRaw,
  };
  return {
    prisma: {
      user: { findUnique },
      // A real transaction undoes its writes when it fails: the fake does the same.
      $transaction: async (callback: (client: typeof tx) => Promise<unknown>, options: unknown) => {
        transactionOptions(options);
        const reviews = [...db.reviews];
        const providers = db.providers.map((provider) => ({ ...provider }));
        const notifications = [...db.notifications];
        try {
          return await callback(tx);
        } catch (error) {
          db.reviews = reviews;
          db.providers = providers;
          db.notifications = notifications;
          throw error;
        }
      },
    },
  };
});

const SECRET = 'test-secret-for-review-tests-0123456789abcdef0123';
const NOW = new Date('2026-12-18T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
    { id: 'admin-1', name: 'Admin', phone: '+21620000005', role: 'ADMIN' },
  ];
  db.bookings = [
    { id: 'booking-1', status: 'COMPLETED', clientId: 'client-1', providerId: 'profile-1' },
  ];
  db.reviews = [];
  db.providers = [{ id: 'profile-1', ratingAvg: 0, ratingCount: 0 }];
  transactionOptions.mockReset();
  db.notifications = [];
  notificationCreate.mockReset().mockImplementation(async ({ data }) => {
    db.notifications.push(data);
    return data;
  });

  queryRaw.mockReset().mockResolvedValue([]);
  reviewAggregate.mockReset().mockImplementation(async ({ where }) => {
    const ratings = db.reviews
      .filter((item) => item.providerId === where.providerId)
      .map((item) => item.rating);
    return {
      _avg: { rating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null },
      _count: { rating: ratings.length },
    };
  });
  providerUpdate.mockReset().mockImplementation(async ({ where, data }) => {
    const row = db.providers.find((provider) => provider.id === where.id);
    if (!row) throw new Error('provider not found');
    Object.assign(row, data);
    return row;
  });

  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key as keyof UserRow]]),
    );
  });
  bookingFindFirst.mockReset().mockImplementation(async ({ where }) => {
    const row = db.bookings.find(
      (candidate) => candidate.id === where.id && candidate.clientId === where.clientId,
    );
    if (!row) return null;
    const review = db.reviews.find((item) => item.bookingId === row.id);
    return {
      status: row.status,
      providerId: row.providerId,
      review: review ? { id: review.id } : null,
      provider: { userId: 'provider-user-1' },
    };
  });
  reviewCreate.mockReset().mockImplementation(async ({ data }) => {
    // The unique Review.bookingId of the database.
    if (db.reviews.some((item) => item.bookingId === data.bookingId)) {
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    }
    const row: ReviewRow = {
      id: `review-${db.reviews.length + 1}`,
      createdAt: new Date(),
      reply: null,
      replyAt: null,
      ...data,
    };
    db.reviews.push(row);
    const author = db.users.find((user) => user.id === data.clientId);
    return { ...row, client: { name: author?.name ?? '' } };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function post(token: string | undefined, id: string, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  return POST(
    new Request(`http://localhost/api/bookings/${id}/review`, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

const valid = { rating: 5, comment: 'Travail rapide et propre.' };
const as = async (userId: string, role: Role, body: unknown = valid, id = 'booking-1') =>
  post(await signToken({ userId, role }), id, body);
const asClient = (body: unknown = valid, id = 'booking-1') => as('client-1', 'CLIENT', body, id);

describe('POST /api/bookings/[id]/review: the review is created', () => {
  it('answers 201 with the review object of the contract', async () => {
    const response = await asClient();

    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      review: {
        id: 'review-1',
        bookingId: 'booking-1',
        rating: 5,
        comment: 'Travail rapide et propre.',
        authorName: 'Leila K.',
        photos: [],
        createdAt: NOW.toISOString(),
        reply: null,
        replyAt: null,
      },
    });
    expect(db.reviews).toHaveLength(1);
  });

  it('takes the client and the provider from the token and the booking, not from the body', async () => {
    const response = await asClient({
      ...valid,
      clientId: 'client-2',
      providerId: 'profile-9',
      bookingId: 'booking-9',
      id: 'chosen',
    });

    expect(response.status).toBe(201);
    expect(db.reviews[0]).toMatchObject({
      bookingId: 'booking-1',
      clientId: 'client-1',
      providerId: 'profile-1',
    });
    expect(db.reviews[0].id).toBe('review-1');
  });

  it('trims the comment', async () => {
    await asClient({ rating: 4, comment: '  Très bien.  ' });
    expect(db.reviews[0].comment).toBe('Très bien.');
  });

  it('does not send the email, the phone or the ids of the people', async () => {
    const text = JSON.stringify(await (await asClient()).json());
    expect(text).not.toContain('client-1');
    expect(text).not.toContain('profile-1');
    expect(text).not.toContain('+216');
  });
});

describe('POST /api/bookings/[id]/review: who can call it', () => {
  it('answers 401 without a token', async () => {
    const response = await post(undefined, 'booking-1', valid);
    expect(response.status).toBe(401);
    expect(db.reviews).toHaveLength(0);
  });

  it('answers 401 for a token that is not valid', async () => {
    expect((await post('not-a-token', 'booking-1', valid)).status).toBe(401);
  });

  it.each([
    ['PROVIDER', 'provider-user-1'],
    ['ADMIN', 'admin-1'],
  ] as const)('answers 403 for a %s', async (role, userId) => {
    const response = await as(userId, role);
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
    expect(db.reviews).toHaveLength(0);
  });
});

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Booking not found.' } };

describe('POST /api/bookings/[id]/review: 404', () => {
  it('answers 404 for a booking that does not exist', async () => {
    const response = await asClient(valid, 'nobody');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
  });

  it('answers the same 404 for the booking of another client', async () => {
    const response = await as('client-2', 'CLIENT');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    expect(db.reviews).toHaveLength(0);
  });

  it('answers 404 for an id that is empty or too long', async () => {
    expect((await asClient(valid, ' ')).status).toBe(404);
    expect((await asClient(valid, 'a'.repeat(65))).status).toBe(404);
  });

  it("answers 404 before it says anything about the body of a booking that is not the caller's", async () => {
    // Even a review that could not pass the validation: the id is checked first.
    expect((await asClient({}, 'a'.repeat(65))).status).toBe(404);
  });
});

describe('POST /api/bookings/[id]/review: 409', () => {
  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'DECLINED', 'CANCELLED'])(
    'answers BOOKING_NOT_COMPLETED for a %s booking',
    async (status) => {
      db.bookings[0].status = status;

      const response = await asClient();

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: { code: 'BOOKING_NOT_COMPLETED', message: 'The booking is not completed yet.' },
      });
      expect(db.reviews).toHaveLength(0);
    },
  );

  it('answers REVIEW_ALREADY_EXISTS for a booking that has a review, and keeps the first one', async () => {
    expect((await asClient()).status).toBe(201);

    const response = await asClient({ rating: 1, comment: 'Autre avis.' });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'REVIEW_ALREADY_EXISTS', message: 'This booking already has a review.' },
    });
    expect(db.reviews).toHaveLength(1);
    expect(db.reviews[0].rating).toBe(5);
  });

  it('answers REVIEW_ALREADY_EXISTS when the database refuses a second review at the same time', async () => {
    // Both requests read "no review yet"; the unique column refuses the second write.
    db.reviews.push({
      id: 'review-x',
      bookingId: 'booking-1',
      clientId: 'client-1',
      providerId: 'profile-1',
      rating: 3,
      comment: 'Premier.',
      createdAt: NOW,
      reply: null,
      replyAt: null,
    });
    bookingFindFirst.mockResolvedValueOnce({
      status: 'COMPLETED',
      providerId: 'profile-1',
      review: null,
      provider: { userId: 'provider-user-1' },
    });

    const response = await asClient();

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('REVIEW_ALREADY_EXISTS');
    expect(db.reviews).toHaveLength(1);
  });

  it('does not hide another database error', async () => {
    reviewCreate.mockRejectedValueOnce(new Error('connection lost'));
    await expect(asClient()).rejects.toThrow('connection lost');
  });
});

describe('POST /api/bookings/[id]/review: 400', () => {
  it.each([
    [{ rating: 0, comment: 'Ok.' }, 'rating'],
    [{ rating: 6, comment: 'Ok.' }, 'rating'],
    [{ rating: 4.5, comment: 'Ok.' }, 'rating'],
    [{ rating: '5', comment: 'Ok.' }, 'rating'],
    [{ comment: 'Ok.' }, 'rating'],
    [{ rating: 5, comment: '' }, 'comment'],
    [{ rating: 5, comment: '   ' }, 'comment'],
    [{ rating: 5, comment: 'a'.repeat(1001) }, 'comment'],
    [{ rating: 5 }, 'comment'],
  ])('answers VALIDATION_ERROR for %j', async (body, field) => {
    const response = await asClient(body);

    expect(response.status).toBe(400);
    const { error } = await response.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(error.fields)).toEqual([field]);
    expect(db.reviews).toHaveLength(0);
  });

  it('answers 400 for a body that is not JSON, or not an object', async () => {
    for (const body of ['not json', '[]', '"text"', 'null']) {
      const response = await asClient(body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('checks the body before it looks at the status of the booking', async () => {
    db.bookings[0].status = 'PENDING';
    expect((await asClient({ rating: 9, comment: 'x' })).status).toBe(400);
  });
});

describe('POST /api/bookings/[id]/review: the rating of the provider', () => {
  const addBooking = (id: string, providerId = 'profile-1') =>
    db.bookings.push({ id, status: 'COMPLETED', clientId: 'client-1', providerId });
  const review = (id: string, rating: number) => asClient({ rating, comment: 'Avis.' }, id);

  it('counts the first review', async () => {
    await review('booking-1', 4);
    expect(db.providers[0]).toEqual({ id: 'profile-1', ratingAvg: 4, ratingCount: 1 });
  });

  it('recomputes the average and the count from all the reviews, rounded to 2 decimals', async () => {
    addBooking('booking-2');
    addBooking('booking-3');

    await review('booking-1', 5);
    expect(db.providers[0]).toMatchObject({ ratingAvg: 5, ratingCount: 1 });
    await review('booking-2', 4);
    expect(db.providers[0]).toMatchObject({ ratingAvg: 4.5, ratingCount: 2 });
    await review('booking-3', 4);
    // 13 / 3 = 4.333...
    expect(db.providers[0]).toMatchObject({ ratingAvg: 4.33, ratingCount: 3 });
  });

  it('rounds 4.666... up to 4.67, like the seed', async () => {
    addBooking('booking-2');
    addBooking('booking-3');
    await review('booking-1', 5);
    await review('booking-2', 5);
    await review('booking-3', 4);
    expect(db.providers[0]).toMatchObject({ ratingAvg: 4.67, ratingCount: 3 });
  });

  it('counts the reviews that were already there, not only the ones of this session', async () => {
    // Stored numbers that are out of date: the next review puts them right.
    db.providers[0] = { id: 'profile-1', ratingAvg: 1, ratingCount: 99 };
    db.reviews.push(
      {
        id: 'old-1',
        bookingId: 'old-b1',
        clientId: 'client-2',
        providerId: 'profile-1',
        rating: 2,
        comment: 'a',
        createdAt: NOW,
        reply: null,
        replyAt: null,
      },
      {
        id: 'old-2',
        bookingId: 'old-b2',
        clientId: 'client-2',
        providerId: 'profile-1',
        rating: 4,
        comment: 'b',
        createdAt: NOW,
        reply: null,
        replyAt: null,
      },
    );

    await review('booking-1', 3);

    expect(db.providers[0]).toEqual({ id: 'profile-1', ratingAvg: 3, ratingCount: 3 });
  });

  it('does not touch the rating of another provider', async () => {
    db.providers.push({ id: 'profile-2', ratingAvg: 3.5, ratingCount: 10 });
    await review('booking-1', 5);
    expect(db.providers[1]).toEqual({ id: 'profile-2', ratingAvg: 3.5, ratingCount: 10 });
  });

  it('does not change the rating when the review is refused', async () => {
    db.bookings[0].status = 'IN_PROGRESS';
    expect((await review('booking-1', 5)).status).toBe(409);
    expect((await asClient({ rating: 9, comment: 'x' })).status).toBe(400);
    expect((await as('client-2', 'CLIENT')).status).toBe(404);
    db.bookings[0].status = 'COMPLETED';
    expect((await review('booking-1', 5)).status).toBe(201);
    expect((await review('booking-1', 1)).status).toBe(409);

    expect(db.providers[0]).toEqual({ id: 'profile-1', ratingAvg: 5, ratingCount: 1 });
    expect(providerUpdate).toHaveBeenCalledTimes(1);
  });

  it('keeps no review when the rating could not be saved', async () => {
    providerUpdate.mockRejectedValueOnce(new Error('connection lost'));

    await expect(review('booking-1', 5)).rejects.toThrow('connection lost');

    expect(db.reviews).toHaveLength(0);
    expect(db.providers[0]).toEqual({ id: 'profile-1', ratingAvg: 0, ratingCount: 0 });
  });

  it('locks the provider and reads committed data, so two reviews at once do not hide each other', async () => {
    await review('booking-1', 5);

    expect(transactionOptions).toHaveBeenCalledWith({ isolationLevel: 'ReadCommitted' });
    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sql = (queryRaw.mock.calls[0][0] as string[]).join('?');
    expect(sql).toContain('FROM provider_profiles');
    expect(sql).toContain('FOR UPDATE');
    expect(queryRaw.mock.calls[0][1]).toBe('profile-1');
  });
});

describe('POST /api/bookings/[id]/review: the notification of the provider', () => {
  it('tells the provider of the new review, in the same transaction', async () => {
    const response = await asClient({ rating: 4, comment: 'Travail rapide et propre.' });

    expect(response.status).toBe(201);
    expect(db.notifications).toEqual([
      {
        userId: 'provider-user-1',
        type: 'REVIEW_RECEIVED',
        title: 'Nouvel avis',
        body: 'Leila K. a laissé un avis de 4/5.',
        data: { bookingId: 'booking-1' },
      },
    ]);
  });

  it('creates nothing for a review that is refused', async () => {
    expect((await asClient({ rating: 9, comment: 'x' })).status).toBe(400);
    expect((await as('client-2', 'CLIENT')).status).toBe(404);
    db.bookings[0].status = 'PENDING';
    expect((await asClient()).status).toBe(409);
    db.bookings[0].status = 'COMPLETED';
    expect((await asClient()).status).toBe(201);
    db.notifications = [];
    expect((await asClient()).status).toBe(409);

    expect(db.notifications).toEqual([]);
  });

  it('keeps no review and no rating when the notification could not be saved', async () => {
    notificationCreate.mockRejectedValueOnce(new Error('notifications are down'));

    await expect(asClient()).rejects.toThrow('notifications are down');

    expect(db.reviews).toHaveLength(0);
    expect(db.providers[0]).toEqual({ id: 'profile-1', ratingAvg: 0, ratingCount: 0 });
    expect(db.notifications).toEqual([]);
  });
});
