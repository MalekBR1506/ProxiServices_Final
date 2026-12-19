import type { ProviderReview } from '@/lib/providers';

// The reviews of the provider page, page by page (docs/api-contract.md, "List a provider's reviews").
export const REVIEWS_PAGE = 3;

// The orders the server knows (`?sort=`), in the order the screen offers them.
export const REVIEW_SORTS = ['recent', 'best', 'worst'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

export type ReviewsAnswer = { items: ProviderReview[]; total: number };

export function reviewsPath(providerId: string, sort: ReviewSort, page: number): string {
  return `/api/providers/${encodeURIComponent(providerId)}/reviews?sort=${sort}&page=${page}&limit=${REVIEWS_PAGE}`;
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
