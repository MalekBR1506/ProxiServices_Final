import { describe, expect, it } from 'vitest';

import { Prisma } from '@/app/generated/prisma/client';
import { bookingSelect, serializeBooking, type BookingRow } from '@/lib/booking/serialize';

const row: BookingRow = {
  id: 'cm4bk0001',
  status: 'ACCEPTED',
  scheduledAt: new Date('2026-12-08T09:30:00.000Z'),
  address: 'Rue de la République, Ben Arous',
  description: 'Fuite chauffe-eau. Vanne déjà fermée.',
  urgent: false,
  createdAt: new Date('2026-12-01T08:43:00.000Z'),
  updatedAt: new Date('2026-12-02T08:43:00.000Z'),
  acceptedAt: new Date('2026-12-02T08:43:00.000Z'),
  startedAt: null,
  completedAt: null,
  client: { id: 'cm4us0001', name: 'Leila Karoui', phone: '+21620000001' },
  provider: {
    id: 'cm4pp0001',
    phone: '+21620000002',
    ratingAvg: 4.9,
    ratingCount: 32,
    user: { name: 'Sami Trabelsi' },
    categories: [{ slug: 'electricity' }],
  },
  service: {
    id: 'cm4sv0001',
    title: 'Réparation chauffe-eau',
    priceMin: new Prisma.Decimal('40'),
    priceMax: new Prisma.Decimal('90'),
    category: { slug: 'plumbing' },
  },
  review: null,
};

describe('serializeBooking', () => {
  it('builds the booking object of the contract', () => {
    expect(serializeBooking(row)).toEqual({
      id: 'cm4bk0001',
      status: 'ACCEPTED',
      scheduledAt: '2026-12-08T09:30:00.000Z',
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      urgent: false,
      createdAt: '2026-12-01T08:43:00.000Z',
      updatedAt: '2026-12-02T08:43:00.000Z',
      acceptedAt: '2026-12-02T08:43:00.000Z',
      startedAt: null,
      completedAt: null,
      client: { id: 'cm4us0001', name: 'Leila Karoui', phone: '+21620000001' },
      provider: {
        id: 'cm4pp0001',
        name: 'Sami Trabelsi',
        phone: '+21620000002',
        ratingAvg: 4.9,
        ratingCount: 32,
      },
      categorySlug: 'plumbing',
      service: {
        id: 'cm4sv0001',
        title: 'Réparation chauffe-eau',
        priceMin: '40.000',
        priceMax: '90.000',
      },
      review: null,
    });
  });

  it('sends the urgent flag as it is stored', () => {
    expect(serializeBooking({ ...row, urgent: true }).urgent).toBe(true);
    expect(serializeBooking(row).urgent).toBe(false);
  });

  it('sends prices as strings with three decimals, and null when there is no price', () => {
    const priced = serializeBooking({
      ...row,
      service: {
        id: 's',
        title: 'T',
        priceMin: new Prisma.Decimal('0.5'),
        priceMax: new Prisma.Decimal('1234.5675'),
        category: { slug: 's' },
      },
    });
    const free = serializeBooking({
      ...row,
      service: { id: 's', title: 'T', priceMin: null, priceMax: null, category: { slug: 's' } },
    });

    expect(priced.service).toMatchObject({ priceMin: '0.500', priceMax: '1234.568' });
    expect(free.service).toMatchObject({ priceMin: null, priceMax: null });
  });

  it('has a null service when the booking has none', () => {
    expect(serializeBooking({ ...row, service: null }).service).toBeNull();
  });

  it('sends the review once the client has written one', () => {
    const review = {
      id: 'cm4rv0001',
      bookingId: 'cm4bk0001',
      rating: 5,
      comment: 'Travail rapide et propre.',
      createdAt: new Date('2026-12-09T08:00:00.000Z'),
      client: { name: 'Leila Karoui' },
    };

    expect(serializeBooking({ ...row, review }).review).toMatchObject({
      id: 'cm4rv0001',
      rating: 5,
      authorName: 'Leila K.',
    });
  });

  it('copies only the documented fields, whatever else the row holds', () => {
    const polluted = {
      ...row,
      clientId: 'x',
      passwordHash: 'secret',
      client: { ...row.client, email: 'leila@example.tn', passwordHash: 'secret' },
      provider: { ...row.provider, userId: 'u1', user: { name: 'Sami', email: 's@example.tn' } },
    } as BookingRow;

    const text = JSON.stringify(serializeBooking(polluted));

    expect(text).not.toMatch(/secret|email|passwordHash|clientId|userId|@example/);
  });
});

describe('bookingSelect', () => {
  it('never selects an email, a password or the id of a user account', () => {
    const text = JSON.stringify(bookingSelect);

    expect(text).not.toMatch(/email|password|userId/i);
  });
});
