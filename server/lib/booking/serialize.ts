import type { BookingStatus, Governorate, Prisma } from '@/app/generated/prisma/client';
import { reviewSelect, serializeReview, type ReviewObject } from '@/lib/review/serialize';

// The booking object of docs/api-contract.md ("The booking object"), shared by the booking routes.

// The only fields that are read from the database. The password hash, the email and the id of the
// provider's user account are not in the list, so they can not leave by mistake.
export const bookingSelect = {
  id: true,
  status: true,
  scheduledAt: true,
  address: true,
  latitude: true,
  longitude: true,
  governorate: true,
  area: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  acceptedAt: true,
  startedAt: true,
  completedAt: true,
  client: { select: { id: true, name: true, phone: true } },
  provider: {
    select: {
      id: true,
      phone: true,
      ratingAvg: true,
      ratingCount: true,
      user: { select: { name: true } },
      categories: { select: { slug: true }, orderBy: { slug: 'asc' }, take: 1 },
    },
  },
  service: {
    select: {
      id: true,
      title: true,
      priceMin: true,
      priceMax: true,
      category: { select: { slug: true } },
    },
  },
  review: { select: reviewSelect },
} satisfies Prisma.BookingSelect;

export type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

// The same, plus what a notification needs: the id of the client and of the provider's USER account.
// The routes that write a booking read this one; serializeBooking only copies the contract's fields,
// so these two ids never leave in an answer.
export const bookingWithPartiesSelect = {
  id: true,
  status: true,
  scheduledAt: true,
  address: true,
  latitude: true,
  longitude: true,
  governorate: true,
  area: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  acceptedAt: true,
  startedAt: true,
  completedAt: true,
  clientId: true,
  client: { select: { id: true, name: true, phone: true } },
  provider: {
    select: {
      id: true,
      userId: true,
      phone: true,
      ratingAvg: true,
      ratingCount: true,
      user: { select: { name: true } },
      categories: { select: { slug: true }, orderBy: { slug: 'asc' }, take: 1 },
    },
  },
  service: {
    select: {
      id: true,
      title: true,
      priceMin: true,
      priceMax: true,
      category: { select: { slug: true } },
    },
  },
  review: { select: reviewSelect },
} satisfies Prisma.BookingSelect;

export type BookingObject = {
  id: string;
  status: BookingStatus;
  scheduledAt: string;
  address: string;
  // The position of the job, sent by the client, and the governorate and area derived from it
  // (lib/geo, approximate near a border). All null for a booking made without a position.
  latitude: number | null;
  longitude: number | null;
  governorate: Governorate | null;
  area: string | null;
  description: string;
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  // The phone of the client is null until the provider has accepted the booking.
  client: { id: string; name: string; phone: string | null };
  provider: { id: string; name: string; phone: string; ratingAvg: number; ratingCount: number };
  // The slug of the trade of the booking: the service's, else the provider's first one.
  categorySlug: string | null;
  service: {
    id: string;
    title: string;
    priceMin: string | null;
    priceMax: string | null;
  } | null;
  // null while the client has not reviewed the booking.
  review: ReviewObject | null;
};

const iso = (date: Date | null): string | null => (date ? date.toISOString() : null);

// Prices are in Tunisian dinars with three decimals, sent as strings so that no precision is lost.
const price = (value: Prisma.Decimal | null): string | null => (value ? value.toFixed(3) : null);

// The statuses of a booking the provider has accepted and that still goes on, or is done.
export const SHOWS_CLIENT_PHONE: readonly BookingStatus[] = [
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
];

export function serializeBooking(row: BookingRow): BookingObject {
  return {
    id: row.id,
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    governorate: row.governorate,
    area: row.area,
    description: row.description,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    acceptedAt: iso(row.acceptedAt),
    startedAt: iso(row.startedAt),
    completedAt: iso(row.completedAt),
    client: {
      id: row.client.id,
      name: row.client.name,
      phone: SHOWS_CLIENT_PHONE.includes(row.status) ? row.client.phone : null,
    },
    provider: {
      id: row.provider.id,
      name: row.provider.user.name,
      phone: row.provider.phone,
      ratingAvg: row.provider.ratingAvg,
      ratingCount: row.provider.ratingCount,
    },
    categorySlug: row.service?.category.slug ?? row.provider.categories[0]?.slug ?? null,
    service: row.service
      ? {
          id: row.service.id,
          title: row.service.title,
          priceMin: price(row.service.priceMin),
          priceMax: price(row.service.priceMax),
        }
      : null,
    review: row.review ? serializeReview(row.review) : null,
  };
}
