import { Prisma, type Role } from '@/app/generated/prisma/client';
import { notifyReviewReceived } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';
import type { CreateReviewInput } from '@/lib/validation/review';

import { reviewSelect, serializeReview, type ReviewObject } from './serialize';
import { refreshProviderRating } from './stats';

// Reviewing a booking (docs/api-contract.md, "Review a booking").

export type CreateReviewResult =
  | { kind: 'created'; review: ReviewObject }
  | { kind: 'not-found' }
  | { kind: 'not-completed' }
  | { kind: 'already-reviewed' };

// The unique column Review.bookingId refused a second review.
function isDuplicate(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// Everything happens in ONE transaction, in this order (the order of the answers):
//  1. read the booking with the ownership filter: only the client who made it. A booking that is not
//     the caller's is "not found", the same answer as for one that does not exist;
//  2. it must be COMPLETED;
//  3. it must not have a review yet;
//  4. create the review. The client and the provider come from the booking, never from the request;
//  5. recompute the rating of the provider from all its reviews (lib/review/stats.ts), so the review
//     and the numbers of the provider are saved together or not at all;
//  6. tell the provider (lib/notifications.ts), in the same transaction.
// Two reviews of the same provider at the same time must not hide each other: the transaction runs at
// READ COMMITTED (every read sees what is committed) and takes a lock on the row of the provider before
// it writes, so the second review waits for the first and then counts it.
// Two requests at the same time can both pass step 3: the unique Review.bookingId makes the database
// refuse the second one, which is answered as "already reviewed" too.
export async function createReview(
  user: { id: string; role: Role },
  bookingId: string,
  input: CreateReviewInput,
): Promise<CreateReviewResult> {
  try {
    return await prisma.$transaction(
      async (tx): Promise<CreateReviewResult> => {
        const booking = await tx.booking.findFirst({
          where: { id: bookingId, clientId: user.id },
          select: {
            status: true,
            providerId: true,
            review: { select: { id: true } },
            provider: { select: { userId: true } },
          },
        });
        if (!booking) return { kind: 'not-found' };
        if (booking.status !== 'COMPLETED') return { kind: 'not-completed' };
        if (booking.review) return { kind: 'already-reviewed' };

        await tx.$queryRaw`SELECT id FROM provider_profiles WHERE id = ${booking.providerId} FOR UPDATE`;

        const row = await tx.review.create({
          data: {
            bookingId,
            clientId: user.id,
            providerId: booking.providerId,
            rating: input.rating,
            comment: input.comment,
          },
          select: reviewSelect,
        });
        await refreshProviderRating(tx, booking.providerId);
        // The provider is told in the same transaction: no review without its notification.
        await notifyReviewReceived(
          tx,
          row,
          row.client.name,
          booking.provider.userId,
          booking.providerId,
        );
        return { kind: 'created', review: serializeReview(row) };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  } catch (error) {
    if (isDuplicate(error)) return { kind: 'already-reviewed' };
    throw error;
  }
}
