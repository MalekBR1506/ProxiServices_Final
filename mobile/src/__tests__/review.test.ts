import i18n from '@/i18n';
import { canReview, type ClientBooking } from '@/lib/bookings';
import {
  COMMENT_MAX,
  filledStars,
  ratingLabel,
  reviewErrorMessage,
  reviewPath,
  reviewStrings,
  starLabel,
  validateReview,
} from '@/lib/review';

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

const booking = (patch: Partial<ClientBooking>): ClientBooking => ({
  id: 'b1',
  status: 'COMPLETED',
  scheduledAt: '2026-12-01T09:00:00.000Z',
  address: 'Ariana',
  description: 'Fuite',
  provider: { id: 'p1', name: 'Sami' },
  categorySlug: null,
  review: null,
  service: null,
  ...patch,
});

describe('the review button', () => {
  it('shows for a completed booking without a review, and only then', () => {
    expect(canReview(booking({}))).toBe(true);
    expect(canReview(booking({ review: { id: 'r1' } }))).toBe(false);
    for (const status of ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'CANCELLED', 'DECLINED'] as const) {
      expect(canReview(booking({ status }))).toBe(false);
    }
  });
});

describe('review form', () => {
  it('needs 1 to 5 stars and a comment', () => {
    expect(validateReview({ rating: 0, comment: '  ' })).toEqual({
      rating: reviewStrings().ratingRequired,
      comment: reviewStrings().commentRequired,
    });
    expect(validateReview({ rating: 6, comment: 'ok' }).rating).toBeDefined();
    expect(validateReview({ rating: 1, comment: 'ok' })).toEqual({});
    expect(validateReview({ rating: 5, comment: 'a'.repeat(COMMENT_MAX + 1) }).comment).toBe(
      reviewStrings().commentTooLong,
    );
  });

  it('posts to the booking and explains the refusals', () => {
    expect(reviewPath('a b')).toBe('/api/bookings/a%20b/review');
    expect(reviewErrorMessage('REVIEW_ALREADY_EXISTS')).toBe(reviewStrings().alreadyReviewed);
    expect(reviewErrorMessage('BOOKING_NOT_COMPLETED')).toBe(reviewStrings().notCompleted);
  });
});

describe('the star rating', () => {
  it('reads as a note out of 5, with a comma for an average', () => {
    expect(ratingLabel(4)).toBe('Note 4 sur 5');
    expect(ratingLabel(4.25)).toBe('Note 4,3 sur 5');
    expect(ratingLabel(0)).toBe('Note 0 sur 5');
  });

  it('labels each star with the right plural', () => {
    expect([1, 2].map((rating) => starLabel(rating))).toEqual([
      '1 étoile sur 5',
      '2 étoiles sur 5',
    ]);
  });

  it('follows the language of the app', async () => {
    await i18n.changeLanguage('en');
    expect(ratingLabel(4.25)).toBe('Rated 4.3 out of 5');
    expect(starLabel(1)).toBe('1 star out of 5');
    expect(reviewStrings().submit).toBe('Post my review');
    expect(validateReview({ rating: 0, comment: '' }).rating).toBe(
      'Choose a rating from 1 to 5 stars.',
    );
    await i18n.changeLanguage('ar');
    expect(starLabel(2)).toBe('نجمتان من 5');
    expect(reviewStrings().title).toMatch(/[؀-ۿ]/);
  });

  it('fills the nearest whole number of stars, never fewer than 0 or more than 5', () => {
    expect([0, 4, 4.3, 4.5, -1, 7].map(filledStars)).toEqual([0, 4, 4, 5, 0, 5]);
  });
});
