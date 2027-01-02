import type { TFunction } from 'i18next';

import i18n from '@/i18n';
import { errorMessage } from '@/lib/error-messages';
import { formatNumber } from '@/lib/format';

// The review screen (docs/api-contract.md, "Review a booking"): the rules of the form, the path and the
// texts (dictionaries, group `review`). The rules are the same as server/lib/validation/review.ts.

export const RATINGS = [1, 2, 3, 4, 5] as const;
export const COMMENT_MAX = 1000;

export function reviewPath(bookingId: string): string {
  return `/api/bookings/${encodeURIComponent(bookingId)}/review`;
}

export type ReviewForm = { rating: number; comment: string };
export type ReviewErrors = { rating?: string; comment?: string };

// The helpers take the `t` of useTranslation() as an optional last argument: a component passes its own
// `t`, so it redraws when the language changes. Without it they read the current language.
const live: TFunction = i18n.t.bind(i18n);

// The texts of the review screen, in the language of `t`.
export function reviewStrings(t: TFunction = live) {
  return {
    title: t('review.title'),
    back: t('buttons.back'),
    loading: t('review.loading'),
    ratingLabel: t('review.ratingLabel'),
    commentLabel: t('review.commentLabel'),
    commentPlaceholder: t('review.commentPlaceholder'),
    submit: t('review.submit'),
    success: t('review.success'),
    ratingRequired: t('review.ratingRequired'),
    commentRequired: t('review.commentRequired'),
    commentTooLong: t('review.commentTooLong', { count: COMMENT_MAX }),
    unavailableTitle: t('review.unavailableTitle'),
    alreadyReviewed: t('review.alreadyReviewed'),
    notCompleted: t('review.notCompleted'),
    notFound: t('review.notFound'),
  };
}

// "3 étoiles sur 5" (the label of one star button).
export function starLabel(rating: number, t: TFunction = live): string {
  return t('review.starLabel', { count: rating, value: formatNumber(rating) });
}

// What a read-only rating reads as: "Note 4 sur 5", and "Note 4,3 sur 5" for an average.
export function ratingLabel(rating: number, t: TFunction = live): string {
  return t('review.ratingValue', { value: formatNumber(Math.round(rating * 10) / 10) });
}

// How many of the five stars are filled: the nearest whole star.
export function filledStars(rating: number): number {
  return Math.min(RATINGS.length, Math.max(0, Math.round(rating)));
}

export function validateReview({ rating, comment }: ReviewForm, t: TFunction = live): ReviewErrors {
  const texts = reviewStrings(t);
  const errors: ReviewErrors = {};
  if (!RATINGS.some((value) => value === rating)) errors.rating = texts.ratingRequired;
  const length = comment.trim().length;
  if (length === 0) errors.comment = texts.commentRequired;
  else if (length > COMMENT_MAX) errors.comment = texts.commentTooLong;
  return errors;
}

export function reviewErrorMessage(code: string, t: TFunction = live): string {
  const texts = reviewStrings(t);
  if (code === 'REVIEW_ALREADY_EXISTS') return texts.alreadyReviewed;
  if (code === 'BOOKING_NOT_COMPLETED') return texts.notCompleted;
  if (code === 'NOT_FOUND') return texts.notFound;
  return errorMessage(code);
}
