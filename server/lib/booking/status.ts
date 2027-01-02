import type { BookingStatus, Prisma, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { RequestableStatus } from '@/lib/validation/booking';

import { ownBookings } from './access';
import { expireRequests } from './expire';
import { estimateMinutes } from './eta';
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
  | { kind: 'expired' }
  | { kind: 'invalid-transition'; from: BookingStatus; to: BookingStatus };

// Everything happens in ONE transaction:
//  1. read the booking with the ownership filter (a booking that is not the caller's is "not found");
//  2. check the change against the lifecycle (canTransition), and that a job is not started, or the
//     provider on the way, before its day (canStartOn);
//  3. write it only if the status is STILL the one that was read: the update is
//     `WHERE id = ? AND status = <the status that was read>`, so it is atomic. If somebody changed the
//     booking in between (for example the client cancelled while the provider accepted), no row is
//     updated and the answer is INVALID_TRANSITION, never a change that the lifecycle forbids.
export async function changeBookingStatus(
  user: { id: string; role: Role },
  id: string,
  to: RequestableStatus,
  // Where the provider is, for ON_THE_WAY: read once on their phone when they tap.
  position?: { latitude: number; longitude: number },
): Promise<ChangeStatusResult> {
  // Before anything else: an answer that comes too late must not be accepted. Outside the
  // transaction, so the expiry is kept even though the answer is refused.
  await expireRequests({ id, ...ownBookings(user) });

  return prisma.$transaction(async (tx): Promise<ChangeStatusResult> => {
    const current = await tx.booking.findFirst({
      where: { id, ...ownBookings(user) },
      select: { status: true, scheduledAt: true, latitude: true, longitude: true },
    });
    if (!current) return { kind: 'not-found' };

    if (current.status === 'EXPIRED' && (to === 'ACCEPTED' || to === 'DECLINED')) {
      return { kind: 'expired' };
    }

    if (!canTransition(current.status, to, user.role)) {
      return { kind: 'invalid-transition', from: current.status, to };
    }

    if (
      (to === 'IN_PROGRESS' || to === 'ON_THE_WAY') &&
      !canStartOn(current.scheduledAt, new Date())
    ) {
      return { kind: 'too-early' };
    }

    // The date of the moment, for the three changes that have one (the table of the contract).
    const data: Prisma.BookingUpdateManyMutationInput = { status: to };
    const now = new Date();
    if (to === 'ACCEPTED') data.acceptedAt = now;
    // The time is known only when both the client's point and the provider's point are.
    let etaMinutes: number | null = null;
    if (to === 'ON_THE_WAY') {
      data.onTheWayAt = now;
      if (position && current.latitude !== null && current.longitude !== null) {
        etaMinutes = estimateMinutes(position, {
          latitude: current.latitude,
          longitude: current.longitude,
        });
      }
      data.etaMinutes = etaMinutes;
    }
    if (to === 'IN_PROGRESS') data.startedAt = now;
    if (to === 'COMPLETED') data.completedAt = now;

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
    await notifyStatusChanged(tx, row, to, etaMinutes);
    return { kind: 'updated', booking: serializeBooking(row) };
  });
}
