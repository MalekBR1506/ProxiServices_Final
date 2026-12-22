import { errorMessage } from '@/lib/error-messages';

// The review screen (docs/api-contract.md, "Review a booking"): the rules of the form, the path and the
// French texts. The rules are the same as server/lib/validation/review.ts.

export const RATINGS = [1, 2, 3, 4, 5] as const;
export const COMMENT_MAX = 1000;

export function reviewPath(bookingId: string): string {
  return `/api/bookings/${encodeURIComponent(bookingId)}/review`;
}

export type ReviewForm = { rating: number; comment: string };
export type ReviewErrors = { rating?: string; comment?: string };

export const REVIEW_STRINGS = {
  title: 'Laisser un avis',
  back: 'Retour',
  loading: 'Chargement de la réservation',
  ratingLabel: 'Votre note',
  commentLabel: 'Votre commentaire',
  commentPlaceholder: 'Comment s’est passée l’intervention ?',
  submit: 'Publier mon avis',
  success: 'Merci pour votre avis.',
  ratingRequired: 'Choisissez une note de 1 à 5 étoiles.',
  commentRequired: 'Écrivez un commentaire.',
  commentTooLong: `${COMMENT_MAX} caractères au maximum.`,
  unavailableTitle: 'Avis indisponible',
  alreadyReviewed: 'Vous avez déjà donné votre avis sur cette réservation.',
  notCompleted: 'Vous pourrez donner votre avis une fois l’intervention terminée.',
  notFound: 'Réservation introuvable.',
} as const;

export function starLabel(rating: number): string {
  return `${rating} ${rating === 1 ? 'étoile' : 'étoiles'} sur 5`;
}

// What a read-only rating reads as: "Note 4 sur 5", and "Note 4,3 sur 5" for an average.
export function ratingLabel(rating: number): string {
  const shown = String(Math.round(rating * 10) / 10).replace('.', ',');
  return `Note ${shown} sur 5`;
}

// How many of the five stars are filled: the nearest whole star.
export function filledStars(rating: number): number {
  return Math.min(RATINGS.length, Math.max(0, Math.round(rating)));
}

export function validateReview({ rating, comment }: ReviewForm): ReviewErrors {
  const errors: ReviewErrors = {};
  if (!RATINGS.some((value) => value === rating)) errors.rating = REVIEW_STRINGS.ratingRequired;
  const length = comment.trim().length;
  if (length === 0) errors.comment = REVIEW_STRINGS.commentRequired;
  else if (length > COMMENT_MAX) errors.comment = REVIEW_STRINGS.commentTooLong;
  return errors;
}

export function reviewErrorMessage(code: string): string {
  if (code === 'REVIEW_ALREADY_EXISTS') return REVIEW_STRINGS.alreadyReviewed;
  if (code === 'BOOKING_NOT_COMPLETED') return REVIEW_STRINGS.notCompleted;
  if (code === 'NOT_FOUND') return REVIEW_STRINGS.notFound;
  return errorMessage(code);
}
