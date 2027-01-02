import type { BookingStatus, Prisma, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { EstimateInput, RequestableStatus } from '@/lib/validation/booking';

import { ownBookings } from './access';
import { needsOverrunReason } from './estimate-rules';
import { notifyStatusChanged } from '@/lib/notifications';

import { bookingWithPartiesSelect, serializeBooking, type BookingObject } from './serialize';
import { canStartOn } from './start-day';
import { canTransition } from './transitions';

// Changing the status of a booking (docs/api-contract.md, "Change the status"; the lifecycle is in
// docs/bookings.md).

export type ChangeStatusResult =
  | { kind: 'updated'; booking: BookingObject }
  | { kind: 'not-found' }
  | { kind: 'too-early' }
  | { kind: 'estimate-not-confirmed' }
  | { kind: 'reason-required' }
  | { kind: 'invalid-transition'; from: BookingStatus; to: BookingStatus };

// Everything happens in ONE transaction:
//  1. read the booking with the ownership filter (a booking that is not the caller's is "not found");
//  2. check the change against the lifecycle (canTransition), and that a job is not started before
//     its day (canStartOn);
//  3. write it only if the status is STILL the one that was read: the update is
//     `WHERE id = ? AND status = <the status that was read>`, so it is atomic. If somebody changed the
//     booking in between (for example the client cancelled while the provider accepted), no row is
//     updated and the answer is INVALID_TRANSITION, never a change that the lifecycle forbids.
export function changeBookingStatus(
  user: { id: string; role: Role },
  id: string,
  to: RequestableStatus,
  extra: { finalPriceMillimes?: number; finalPriceReason?: string; estimate?: EstimateInput } = {},
): Promise<ChangeStatusResult> {
  return prisma.$transaction(async (tx): Promise<ChangeStatusResult> => {
    const current = await tx.booking.findFirst({
      where: { id, ...ownBookings(user) },
      select: {
        status: true,
        scheduledAt: true,
        estimateStatus: true,
        estimatedPriceMinMillimes: true,
        estimatedPriceMaxMillimes: true,
      },
    });
    if (!current) return { kind: 'not-found' };

    if (!canTransition(current.status, to, user.role)) {
      return { kind: 'invalid-transition', from: current.status, to };
    }

    if (to === 'IN_PROGRESS' && !canStartOn(current.scheduledAt, new Date())) {
      return { kind: 'too-early' };
    }

    const { finalPriceMillimes, finalPriceReason, estimate } = extra;

    // The estimated price is optional for now: the app of today accepts a booking without it, and then
    // the booking has no estimate to confirm (estimateStatus stays null). When one is sent, the client
    // has to answer it (M35).

    // A job whose estimate the client has not confirmed does not start. A booking accepted before the
    // estimates existed has none (estimateStatus is null) and starts as before.
    if (
      to === 'IN_PROGRESS' &&
      current.estimateStatus !== null &&
      current.estimateStatus !== 'CONFIRMED'
    ) {
      return { kind: 'estimate-not-confirmed' };
    }

    // The final price is optional for now: the app of today completes a job without it. When it is sent
    // it was already validated and is saved; without it the job is completed with no price (`null`).

    // A final price far above the estimate needs a reason that the client can read.
    if (
      to === 'COMPLETED' &&
      finalPriceMillimes !== undefined &&
      finalPriceReason === undefined &&
      needsOverrunReason(
        finalPriceMillimes,
        current.estimatedPriceMinMillimes === null
          ? null
          : {
              minMillimes: current.estimatedPriceMinMillimes,
              maxMillimes: current.estimatedPriceMaxMillimes,
            },
      )
    ) {
      return { kind: 'reason-required' };
    }

    // The date of the moment, for the three changes that have one (the table of the contract).
    const data: Prisma.BookingUpdateManyMutationInput = { status: to };
    const now = new Date();
    if (to === 'ACCEPTED') data.acceptedAt = now;
    if (to === 'ACCEPTED' && estimate) {
      data.estimatedPriceMinMillimes = estimate.minMillimes;
      data.estimatedPriceMaxMillimes = estimate.maxMillimes ?? null;
      data.estimateNote = estimate.note ?? null;
      data.estimateStatus = 'PENDING';
    }
    if (to === 'IN_PROGRESS') data.startedAt = now;
    if (to === 'COMPLETED') {
      data.completedAt = now;
      data.finalPriceMillimes = finalPriceMillimes;
      data.finalPriceReason = finalPriceReason ?? null;
    }

    const changed = await tx.booking.updateMany({
      where: { id, status: current.status },
      data,
    });
    if (changed.count === 0) {
      // Somebody changed the booking after it was read. A plain read would still show the old status
      // (REPEATABLE READ), so the current one is read with a locking read, and `from` tells the truth.
      const now = await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT status FROM bookings WHERE id = ${id} FOR UPDATE`;
      return { kind: 'invalid-transition', from: now[0]?.status ?? current.status, to };
    }

    const row = await tx.booking.findUniqueOrThrow({
      where: { id },
      select: bookingWithPartiesSelect,
    });
    // The other party is told in the same transaction: no change without its notification.
    await notifyStatusChanged(tx, row, to, to === 'ACCEPTED' && estimate !== undefined);
    return { kind: 'updated', booking: serializeBooking(row) };
  });
}
