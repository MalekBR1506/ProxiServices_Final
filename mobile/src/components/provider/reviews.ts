import type { ProviderReview } from '@/lib/providers';

// The reviews of the provider page, page by page (docs/api-contract.md, "List a provider's reviews").
export const REVIEWS_PAGE = 3;

export type ReviewsAnswer = { items: ProviderReview[]; total: number };

export function reviewsPath(providerId: string, page: number): string {
  return `/api/providers/${encodeURIComponent(providerId)}/reviews?page=${page}&limit=${REVIEWS_PAGE}`;
}

// The shown reviews and the next page. A review written between two pages pushes the others down, so
// one can come twice: it is shown once.
export function mergeReviews(
  shown: readonly ProviderReview[],
  next: readonly ProviderReview[],
): ProviderReview[] {
  const ids = new Set(shown.map((review) => review.id));
  return [...shown, ...next.filter((review) => !ids.has(review.id))];
}

export function hasMoreReviews(loadedPages: number, total: number): boolean {
  return loadedPages * REVIEWS_PAGE < total;
}
