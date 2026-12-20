import {
  canSortReviews,
  hasMoreReviews,
  mergeReviews,
  reviewCardWidth,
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

  it('offers an order only from 2 reviews', () => {
    expect(canSortReviews(1)).toBe(false);
    expect(canSortReviews(2)).toBe(true);
  });

  it('keeps about half of the next card on the screen, and never a card wider than 280', () => {
    for (const screen of [360, 393, 430]) {
      const card = reviewCardWidth(screen, 22, 12);
      const next = screen - 22 - card - 12;
      expect(next / card).toBeGreaterThan(0.45);
      expect(next / card).toBeLessThan(0.55);
    }
    expect(reviewCardWidth(1000, 22, 12)).toBe(280);
  });

  it('offers more only while pages are left', () => {
    expect(hasMoreReviews(1, REVIEWS_PAGE)).toBe(false);
    expect(hasMoreReviews(1, REVIEWS_PAGE + 1)).toBe(true);
    expect(hasMoreReviews(2, REVIEWS_PAGE + 1)).toBe(false);
    expect(hasMoreReviews(0, 0)).toBe(false);
  });
});
