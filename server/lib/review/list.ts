import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import {
  REVIEWS_DEFAULT_LIMIT,
  type ListReviewsQuery,
  type ReviewSort,
} from '@/lib/validation/review';

import { reviewSelect, serializeReview, type ReviewObject } from './serialize';

// Listing the reviews of a provider (docs/api-contract.md, "List a provider's reviews").

export type ReviewsPage = {
  items: ReviewObject[];
  page: number;
  limit: number;
  total: number;
  // The rating of the provider as it is stored (kept up to date by lib/review/stats.ts).
  ratingAvg: number;
  ratingCount: number;
};

// Newest first. The last key keeps the order stable, so a review can not appear on two pages (or on
// none) when several were written at the same moment. By rating, equal ratings stay newest first.
const NEWEST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] as const satisfies Prisma.ReviewOrderByWithRelationInput[];

const ORDERS: Record<ReviewSort, Prisma.ReviewOrderByWithRelationInput[]> = {
  recent: [...NEWEST],
  best: [{ rating: 'desc' }, ...NEWEST],
  worst: [{ rating: 'asc' }, ...NEWEST],
};

// null when the provider does not exist or is not APPROVED (pending or suspended): a provider who is
// not open to bookings is not public, so its reviews are not either, and the answer is the same as
// for an id that does not exist. The page and the total come from the same transaction.
export async function listProviderReviews(
  providerId: string,
  query: ListReviewsQuery,
): Promise<ReviewsPage | null> {
  const page = query.page ?? 1;
  const limit = query.limit ?? REVIEWS_DEFAULT_LIMIT;

  return prisma.$transaction(async (tx) => {
    const provider = await tx.providerProfile.findFirst({
      where: { id: providerId, status: 'APPROVED' },
      select: { ratingAvg: true, ratingCount: true },
    });
    if (!provider) return null;

    const [rows, total] = await Promise.all([
      tx.review.findMany({
        where: { providerId },
        select: reviewSelect,
        orderBy: ORDERS[query.sort ?? 'recent'],
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.review.count({ where: { providerId } }),
    ]);

    return {
      items: rows.map(serializeReview),
      page,
      limit,
      total,
      ratingAvg: provider.ratingAvg,
      ratingCount: provider.ratingCount,
    };
  });
}
