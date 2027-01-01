import { Prisma, type Role } from '@/app/generated/prisma/client';
import { notifyReviewReplied } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';

import { canEditReply } from './reply-rules';
import { reviewSelect, serializeReview, type ReviewObject } from './serialize';

// The reply of a provider to a review (docs/api-contract.md, "Reply to a review"). One public reply per
// review, written once and editable for 24 hours.

export type ReplyResult =
  | { kind: 'saved'; review: ReviewObject }
  // The review does not exist or is not about this provider (the same answer for both).
  | { kind: 'not-found' }
  | { kind: 'already-replied' }
  | { kind: 'no-reply' }
  | { kind: 'edit-expired' };

// Only a review of the logged-in provider can be read here: the filter is on the user of the provider
// profile, never on an id of the request.
function findOwnReview(
  tx: Pick<typeof prisma, 'review'>,
  user: { id: string; role: Role },
  reviewId: string,
) {
  return tx.review.findFirst({
    where: { id: reviewId, provider: { userId: user.id } },
    select: {
      ...reviewSelect,
      clientId: true,
      providerId: true,
      provider: { select: { user: { select: { name: true } } } },
    },
  });
}

// The first reply. In ONE transaction: read the review with the ownership filter, refuse when it already
// has a reply, save the reply, and tell the client. The update only applies while `reply` is still empty,
// so two requests at the same time can not both write: the second one is "already replied". The
// transaction runs at READ COMMITTED (like lib/review/create.ts): at the default level MariaDB refuses the
// write of the second request with "record has changed since last read" instead of letting it see the
// first reply.
export async function replyToReview(
  user: { id: string; role: Role },
  reviewId: string,
  reply: string,
): Promise<ReplyResult> {
  return prisma.$transaction(
    async (tx): Promise<ReplyResult> => {
      const review = await findOwnReview(tx, user, reviewId);
      if (!review) return { kind: 'not-found' };
      if (review.reply !== null) return { kind: 'already-replied' };

      const written = await tx.review.updateMany({
        where: { id: review.id, reply: null },
        data: { reply, replyAt: new Date() },
      });
      if (written.count === 0) return { kind: 'already-replied' };

      const saved = await tx.review.findUniqueOrThrow({
        where: { id: review.id },
        select: reviewSelect,
      });
      // The client is told in the same transaction: no reply without its notification. Editing the reply
      // later tells nobody.
      await notifyReviewReplied(
        tx,
        { bookingId: review.bookingId, providerId: review.providerId },
        review.provider.user.name,
        review.clientId,
      );
      return { kind: 'saved', review: serializeReview(saved) };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

// Changes the reply, during the 24 hours after the first reply. `replyAt` does not move.
export async function editReply(
  user: { id: string; role: Role },
  reviewId: string,
  reply: string,
  now: Date = new Date(),
): Promise<ReplyResult> {
  return prisma.$transaction(async (tx): Promise<ReplyResult> => {
    const review = await findOwnReview(tx, user, reviewId);
    if (!review) return { kind: 'not-found' };
    if (review.reply === null || review.replyAt === null) return { kind: 'no-reply' };
    if (!canEditReply(review.replyAt, now)) return { kind: 'edit-expired' };

    const saved = await tx.review.update({
      where: { id: review.id },
      data: { reply },
      select: reviewSelect,
    });
    return { kind: 'saved', review: serializeReview(saved) };
  });
}
