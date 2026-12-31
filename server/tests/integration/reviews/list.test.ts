import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as listRoute } from '@/app/api/providers/[id]/reviews/route';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// The reviews of a provider against the real test database (npm run test:integration): the real
// ordering, skip and take of MariaDB, which the fake of tests/reviews/list-route.test.ts only imitates.

beforeEach(resetDb);
afterAll(disconnectDb);

async function createProvider(status: 'APPROVED' | 'PENDING' | 'SUSPENDED' = 'APPROVED') {
  const { user } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  return prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status,
    },
  });
}

// Writes `count` reviews of the provider, one booking each. `at(index)` gives the date of each.
async function createReviews(providerId: string, count: number, at: (index: number) => Date) {
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  for (let index = 0; index < count; index += 1) {
    const booking = await prisma.booking.create({
      data: {
        number: testBookingNumber(),
        clientId: client.id,
        providerId,
        scheduledAt: new Date('2026-11-01T09:00:00.000Z'),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        status: 'COMPLETED',
      },
    });
    await prisma.review.create({
      data: {
        bookingId: booking.id,
        clientId: client.id,
        providerId,
        rating: (index % 5) + 1,
        comment: `Avis ${index}`,
        createdAt: at(index),
      },
    });
  }
}

const list = (id: string, query = '') =>
  listRoute(new Request(`http://localhost/api/providers/${id}/reviews${query}`), {
    params: Promise.resolve({ id }),
  });

describe('GET /api/providers/[id]/reviews (real database)', () => {
  it('pages through 25 reviews, newest first, without a review on two pages', async () => {
    const provider = await createProvider();
    await createReviews(provider.id, 25, (index) => new Date(Date.UTC(2026, 11, 1, 0, index)));

    const first = await (await list(provider.id)).json();
    const second = await (await list(provider.id, '?page=2')).json();
    const third = await (await list(provider.id, '?page=3')).json();

    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(5);
    expect(third.items).toHaveLength(0);
    expect([first.total, second.total, third.total]).toEqual([25, 25, 25]);
    // The newest review is "Avis 24".
    expect(first.items[0].comment).toBe('Avis 24');
    expect(second.items[4].comment).toBe('Avis 0');
    const ids = [...first.items, ...second.items].map((item: { id: string }) => item.id);
    expect(new Set(ids).size).toBe(25);
    expect(first.items[0].authorName).toBe('Leila K.');
  });

  it('keeps a stable order across pages when every review has the same date', async () => {
    const provider = await createProvider();
    const same = new Date('2026-12-02T10:00:00.000Z');
    await createReviews(provider.id, 7, () => same);

    const seen: string[] = [];
    for (const page of [1, 2, 3, 4]) {
      const body = await (await list(provider.id, `?limit=2&page=${page}`)).json();
      seen.push(...body.items.map((item: { id: string }) => item.id));
    }

    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
  });

  it('sorts by rating, the newest first among equals, across pages', async () => {
    const provider = await createProvider();
    // Ratings 1, 2, 3, 4, 5, 1, 2: "Avis 0" to "Avis 6", each newer than the one before.
    await createReviews(provider.id, 7, (index) => new Date(Date.UTC(2026, 11, 1, 0, index)));

    const comments = async (sort: string) => {
      const seen: string[] = [];
      for (const page of [1, 2]) {
        const body = await (await list(provider.id, `?sort=${sort}&limit=4&page=${page}`)).json();
        seen.push(...body.items.map((item: { comment: string }) => item.comment.slice(-1)));
      }
      return seen.join('');
    };

    expect(await comments('best')).toBe('4326150');
    expect(await comments('worst')).toBe('5061234');
  });

  it('only shows the reviews of the provider asked for, with its stored rating', async () => {
    const provider = await createProvider();
    const other = await createProvider();
    await createReviews(provider.id, 2, (index) => new Date(Date.UTC(2026, 11, 1, 0, index)));
    await createReviews(other.id, 3, (index) => new Date(Date.UTC(2026, 11, 1, 0, index)));
    await prisma.providerProfile.update({
      where: { id: provider.id },
      data: { ratingAvg: 1.5, ratingCount: 2 },
    });

    const body = await (await list(provider.id)).json();

    expect(body.total).toBe(2);
    expect(body).toMatchObject({ ratingAvg: 1.5, ratingCount: 2 });
  });

  it('answers 404 for a provider who is not approved, and for one that does not exist', async () => {
    const pending = await createProvider('PENDING');
    const suspended = await createProvider('SUSPENDED');

    expect((await list(pending.id)).status).toBe(404);
    expect((await list(suspended.id)).status).toBe(404);
    expect((await list('nobody')).status).toBe(404);
  });
});
