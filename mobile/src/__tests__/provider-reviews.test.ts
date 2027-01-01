import {
  hasMoreReviews,
  mergeReviews,
  REVIEWS_PAGE,
  replyHeading,
  reviewsPath,
  reviewSpoken,
} from '@/components/provider/reviews';
import { getProviderStrings } from '@/components/provider/strings';
import type { ProviderReview } from '@/lib/providers';

const review = (id: string): ProviderReview => ({
  id,
  rating: 5,
  comment: 'Bien',
  authorName: 'Leila K.',
  createdAt: '2026-12-08T12:00:00.000Z',
  reply: null,
  replyAt: null,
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

describe('the reply of the provider under a review', () => {
  const replied: ProviderReview = {
    ...review('a'),
    reply: 'Merci Leila !',
    replyAt: '2026-12-09T09:30:00.000Z',
  };

  it('is read after the comment, with its date, by a screen reader', () => {
    const fr = getProviderStrings('fr');
    expect(reviewSpoken(replied, fr)).toBe(
      `Leila K., 5 sur 5, ${fr.reviewDate(replied.createdAt)}. Bien. Réponse de l'artisan, ${fr.reviewDate('2026-12-09T09:30:00.000Z')}: Merci Leila !`,
    );
  });

  it('adds nothing to a review without a reply', () => {
    const fr = getProviderStrings('fr');
    expect(reviewSpoken(review('a'), fr)).toBe(
      `Leila K., 5 sur 5, ${fr.reviewDate(review('a').createdAt)}. Bien`,
    );
  });

  it('has a heading with the title and the date of the first reply', () => {
    const fr = getProviderStrings('fr');
    expect(replyHeading(replied, fr)).toBe(
      `Réponse de l'artisan · ${fr.reviewDate('2026-12-09T09:30:00.000Z')}`,
    );
    expect(replyHeading({ ...replied, replyAt: null }, fr)).toBe("Réponse de l'artisan");
  });

  it('has its texts in French, English and Arabic', () => {
    for (const locale of ['fr', 'en', 'ar'] as const) {
      const strings = getProviderStrings(locale);
      expect([strings.replyTitle, strings.replyReadMore, strings.replyReadLess]).not.toContain('');
    }
    expect(getProviderStrings('ar').replyTitle).not.toMatch(/[A-Za-z]/);
  });
});
