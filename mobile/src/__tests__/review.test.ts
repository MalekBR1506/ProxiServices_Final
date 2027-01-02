import { canReview, type ClientBooking } from '@/lib/bookings';
import {
  COMMENT_MAX,
  filledStars,
  ratingLabel,
  REVIEW_STRINGS,
  reviewErrorMessage,
  reviewPath,
  validateReview,
} from '@/lib/review';

const booking = (patch: Partial<ClientBooking>): ClientBooking => ({
  id: 'b1',
  number: 'DPN-26-000123',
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
      rating: REVIEW_STRINGS.ratingRequired,
      comment: REVIEW_STRINGS.commentRequired,
    });
    expect(validateReview({ rating: 6, comment: 'ok' }).rating).toBeDefined();
    expect(validateReview({ rating: 1, comment: 'ok' })).toEqual({});
    expect(validateReview({ rating: 5, comment: 'a'.repeat(COMMENT_MAX + 1) }).comment).toBe(
      REVIEW_STRINGS.commentTooLong,
    );
  });

  it('posts to the booking and explains the refusals', () => {
    expect(reviewPath('a b')).toBe('/api/bookings/a%20b/review');
    expect(reviewErrorMessage('REVIEW_ALREADY_EXISTS')).toBe(REVIEW_STRINGS.alreadyReviewed);
    expect(reviewErrorMessage('BOOKING_NOT_COMPLETED')).toBe(REVIEW_STRINGS.notCompleted);
  });
});

describe('the star rating', () => {
  it('reads as a note out of 5, with a comma for an average', () => {
    expect(ratingLabel(4)).toBe('Note 4 sur 5');
    expect(ratingLabel(4.25)).toBe('Note 4,3 sur 5');
    expect(ratingLabel(0)).toBe('Note 0 sur 5');
  });

  it('fills the nearest whole number of stars, never fewer than 0 or more than 5', () => {
    expect([0, 4, 4.3, 4.5, -1, 7].map(filledStars)).toEqual([0, 4, 4, 5, 0, 5]);
  });
});
