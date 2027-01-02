import type { ProviderReview } from '@/lib/providers';

import type { ProviderStrings } from './strings';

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

// A reply longer than this many lines is cut, and a tap shows all of it.
export const REPLY_COLLAPSED_LINES = 4;

// What a screen reader says for a card: the author, the rating, the date, the comment, and the reply of the
// provider (with its date) when there is one.
export function reviewSpoken(review: ProviderReview, strings: ProviderStrings): string {
  const date = strings.reviewDate(review.createdAt);
  const said = `${review.authorName}, ${strings.ratingOutOf(String(review.rating))}, ${date}. ${review.comment}`;
  if (review.reply === null) return said;
  const replyDate = review.replyAt === null ? '' : strings.reviewDate(review.replyAt);
  const title = [strings.replyTitle, replyDate].filter(Boolean).join(', ');
  return `${said}. ${title}: ${review.reply}`;
}

// "Réponse de l'artisan · 9 déc. 2026": the title and the date of the first reply, when it is known.
export function replyHeading(review: ProviderReview, strings: ProviderStrings): string {
  const date = review.replyAt === null ? '' : strings.reviewDate(review.replyAt);
  return [strings.replyTitle, date].filter(Boolean).join(' · ');
}
