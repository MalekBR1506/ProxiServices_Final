import type { ProviderReview } from '@/lib/providers';

// The reviews of the provider page, page by page (docs/api-contract.md, "List a provider's reviews").
export const REVIEWS_PAGE = 10;

// The orders the server knows (`?sort=`), in the order the screen offers them.
export const REVIEW_SORTS = ['recent', 'best', 'worst'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

// Another order changes nothing with a single review.
export function canSortReviews(total: number): boolean {
  return total >= 2;
}

const MAX_CARD_WIDTH = 280;

// The width of a card of the rail: half of the next one stays visible, so that it shows the rail moves.
export function reviewCardWidth(screenWidth: number, sidePadding: number, gap: number): number {
  return Math.min(MAX_CARD_WIDTH, Math.round((screenWidth - sidePadding - gap) / 1.5));
}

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
