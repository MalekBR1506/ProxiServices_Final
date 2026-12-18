import type { Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { CreateReviewInput } from '@/lib/validation/review';

import { reviewSelect, serializeReview, type ReviewObject } from './serialize';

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
//  4. create the review. The client and the provider come from the booking, never from the request.
// Two requests at the same time can both pass step 3: the unique Review.bookingId makes the database
// refuse the second one, which is answered as "already reviewed" too.
export async function createReview(
  user: { id: string; role: Role },
  bookingId: string,
  input: CreateReviewInput,
): Promise<CreateReviewResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<CreateReviewResult> => {
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, clientId: user.id },
        select: { status: true, providerId: true, review: { select: { id: true } } },
      });
      if (!booking) return { kind: 'not-found' };
      if (booking.status !== 'COMPLETED') return { kind: 'not-completed' };
      if (booking.review) return { kind: 'already-reviewed' };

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
      return { kind: 'created', review: serializeReview(row) };
    });
  } catch (error) {
    if (isDuplicate(error)) return { kind: 'already-reviewed' };
    throw error;
  }
}
