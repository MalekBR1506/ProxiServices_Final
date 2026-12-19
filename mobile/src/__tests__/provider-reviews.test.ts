import {
  hasMoreReviews,
  mergeReviews,
  REVIEWS_PAGE,
  reviewsPath,
} from '@/components/provider/reviews';
import type { ProviderReview } from '@/lib/providers';

const review = (id: string): ProviderReview => ({
  id,
  rating: 5,
  comment: 'Bien',
  authorName: 'Leila K.',
  createdAt: '2026-12-08T12:00:00.000Z',
});

describe('the pages of reviews', () => {
  it('asks the public route for one page of the provider', () => {
    expect(reviewsPath('a b', 'best', 2)).toBe(
      `/api/providers/a%20b/reviews?sort=best&page=2&limit=${REVIEWS_PAGE}`,
    );
  });

  it('adds the next page at the end and never shows a review twice', () => {
    const merged = mergeReviews([review('1'), review('2')], [review('2'), review('3')]);
    expect(merged.map(({ id }) => id)).toEqual(['1', '2', '3']);
  });

  it('offers more only while pages are left', () => {
    expect(hasMoreReviews(1, REVIEWS_PAGE)).toBe(false);
    expect(hasMoreReviews(1, REVIEWS_PAGE + 1)).toBe(true);
    expect(hasMoreReviews(2, REVIEWS_PAGE + 1)).toBe(false);
    expect(hasMoreReviews(0, 0)).toBe(false);
  });
});
