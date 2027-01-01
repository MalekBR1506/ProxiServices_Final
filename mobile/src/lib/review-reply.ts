import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import i18n from '@/i18n';
import type { ProviderReview } from '@/lib/providers';

// The reply of a provider to a review (docs/api-contract.md, "Reply to a review"). The server checks
// every rule again: these are here so the screen answers without a round trip.

export const REPLY_MIN = 2;
export const REPLY_MAX = 500;

// A reply can be changed for this long after the FIRST reply (the same value as the server).
export const REPLY_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

// The reviews of the provider on "Mes avis", newest first.
export const MY_REVIEWS_PAGE = 20;

export function myReviewsPath(profileId: string, page: number): string {
  return `/api/providers/${encodeURIComponent(profileId)}/reviews?sort=recent&page=${page}&limit=${MY_REVIEWS_PAGE}`;
}

export type ReplyProblem = 'tooShort' | 'tooLong';

// What is wrong with a reply, after the spaces around it are removed (the server removes them too).
export function replyProblem(text: string): ReplyProblem | null {
  const length = text.trim().length;
  if (length < REPLY_MIN) return 'tooShort';
  return length > REPLY_MAX ? 'tooLong' : null;
}

// 'reply' while the review has no reply, 'edit' during the 24 hours after the first reply, else null.
export type ReplyAction = 'reply' | 'edit';

export function replyAction(
  review: Pick<ProviderReview, 'reply' | 'replyAt'>,
  now: Date = new Date(),
): ReplyAction | null {
  if (review.reply === null) return 'reply';
  if (review.replyAt === null) return null;
  const first = new Date(review.replyAt).getTime();
  if (Number.isNaN(first)) return null;
  return now.getTime() - first <= REPLY_EDIT_WINDOW_MS ? 'edit' : null;
}

// Sends the reply (POST for a new one, PATCH for a change) and answers the review as the server has it.
export async function sendReply(
  reviewId: string,
  reply: string,
  action: ReplyAction,
): Promise<ProviderReview> {
  const path = `/api/reviews/${encodeURIComponent(reviewId)}/reply`;
  const body = { reply: reply.trim() };
  const answer =
    action === 'reply'
      ? await api.post<{ review: ProviderReview }>(path, body)
      : await api.patch<{ review: ProviderReview }>(path, body);
  return answer.review;
}

const ERROR_KEYS: Record<string, string> = {
  REPLY_ALREADY_EXISTS: 'reviewReply.errors.alreadyExists',
  REPLY_NOT_FOUND: 'reviewReply.errors.notFound',
  REPLY_EDIT_EXPIRED: 'reviewReply.errors.expired',
  NOT_FOUND: 'reviewReply.errors.gone',
  FORBIDDEN: 'reviewReply.errors.forbidden',
};

// The text to show for a failed send, in the current language. A 400 on the reply is shown with the
// rule that was broken; any other code without a text of its own gets the general message.
export function replyErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'VALIDATION_ERROR') return i18n.t('reviewReply.errors.invalid');
    const key = Object.prototype.hasOwnProperty.call(ERROR_KEYS, error.code)
      ? ERROR_KEYS[error.code]
      : undefined;
    if (key !== undefined) return i18n.t(key);
    return errorMessage(error.code);
  }
  return errorMessage(undefined);
}

// The list with one review changed (the server's answer after a reply). The list is not changed.
export function withReview(
  items: readonly ProviderReview[],
  review: ProviderReview,
): ProviderReview[] {
  return items.map((item) => (item.id === review.id ? review : item));
}
