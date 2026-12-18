import type { Prisma } from '@/app/generated/prisma/client';

// The rating of a provider (ProviderProfile.ratingAvg and ratingCount), kept in step with its reviews.

// The average of the ratings, rounded to 2 decimals (4.666... is 4.67), like the seed does. No review
// gives 0.
export function roundRating(average: number | null): number {
  return Math.round((average ?? 0) * 100) / 100;
}

// Recomputes the two numbers from ALL the reviews of the provider and stores them. It is called inside
// the transaction that creates a review, after the review is written, so the new review is counted.
// Recomputing (instead of adding to the old numbers) means a rounding or a missed review can never
// build up: the numbers always say what the reviews say.
export async function refreshProviderRating(
  tx: Prisma.TransactionClient,
  providerId: string,
): Promise<{ ratingAvg: number; ratingCount: number }> {
  const stats = await tx.review.aggregate({
    where: { providerId },
    _avg: { rating: true },
    _count: { rating: true },
  });
  const ratingAvg = roundRating(stats._avg.rating);
  const ratingCount = stats._count.rating;
  await tx.providerProfile.update({
    where: { id: providerId },
    data: { ratingAvg, ratingCount },
  });
  return { ratingAvg, ratingCount };
}
