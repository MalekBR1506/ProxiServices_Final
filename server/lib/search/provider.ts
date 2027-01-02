import { prisma } from '@/lib/prisma';
import { pauseObject } from '@/lib/providers/pause';

import { listedWhere } from './listed';
import { providerSelect, toItem } from './query';

// How many of the latest reviews the page of one provider carries.
export const LATEST_REVIEWS = 10;

// The stars of the breakdown, from 5 to 1.
const STARS = [5, 4, 3, 2, 1] as const;

// The first word of the name of the client: only this leaves the server, never the full name or the
// email. "Leila Ben Salah" -> "Leila".
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}

// The public page of one provider. Same object as an item of the search (name, photo, bio, delegation,
// position, rating, categories, services), plus the `description` of each service: the search list
// does not need it, the page of one provider shows it. Only the fields of `providerSelect` and the
// service description are read (and, for the reviews, the rating, comment, date and the client's name,
// of which only the first name is sent), so no email, phone or password hash can leave. Returns null when the
// provider is not listed (see listed.ts) or does not exist. A provider "En pause" still has a page:
// `paused` is true and `pausedUntil` is the end of the pause (null when there is no end date), so the
// app can show "Indisponible pour le moment" and turn the booking button off.
export async function getListedProvider(id: string) {
  const row = await prisma.providerProfile.findFirst({
    where: { id, ...listedWhere },
    select: {
      ...providerSelect,
      pausedUntil: true,
      services: {
        select: { ...providerSelect.services.select, description: true },
        orderBy: providerSelect.services.orderBy,
      },
    },
  });
  if (row === null) return null;

  const [latest, perStar] = await Promise.all([
    prisma.review.findMany({
      where: { providerId: id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LATEST_REVIEWS,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        client: { select: { name: true } },
      },
    }),
    prisma.review.groupBy({
      by: ['rating'],
      where: { providerId: id },
      _count: { _all: true },
    }),
  ]);

  // toItem keeps the order of the services, so the descriptions line up with them.
  const item = toItem(row);
  const pause = pauseObject(row.pausedUntil, new Date());
  return {
    ...item,
    paused: pause.paused,
    pausedUntil: pause.until,
    services: item.services.map((service, index) => ({
      ...service,
      description: row.services[index].description,
    })),
    // How many reviews have each star, from 5 to 1 (0 for a star nobody gave): the bars of the page.
    ratingBreakdown: STARS.map((stars) => ({
      stars,
      count: perStar.find((group) => group.rating === stars)?._count._all ?? 0,
    })),
    // The latest reviews, newest first. Only the first name of the author.
    reviews: latest.map((review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      authorName: firstName(review.client.name),
      createdAt: review.createdAt.toISOString(),
    })),
  };
}
