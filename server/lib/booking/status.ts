import type { BookingStatus, Prisma, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { RequestableStatus } from '@/lib/validation/booking';

import { ownBookings } from './access';
import { expireRequests } from './expire';
import { notifyStatusChanged } from '@/lib/notifications';

import { bookingWithPartiesSelect, serializeBooking, type BookingObject } from './serialize';
import { canStartOn } from './start-day';
import { canTransition } from './transitions';

// Changing the status of a booking (docs/api-contract.md, "Change the status"; the lifecycle is in
// docs/bookings.md).

// How far ahead a provider can say they arrive, when they accept an urgent request.
export const ARRIVAL_MAX_MS = 12 * 60 * 60 * 1000;

// The length of a slot: an arrival time is checked against the bookings of the same 30 minutes.
const SLOT_MS = 30 * 60 * 1000;

// The start of the 30-minute slot of a moment (the slots start on the hour and the half hour, in
// Tunisia time too: its offset is a whole number of hours).
export function slotStart(moment: Date): Date {
  return new Date(Math.floor(moment.getTime() / SLOT_MS) * SLOT_MS);
}

export type ChangeStatusResult =
  | { kind: 'updated'; booking: BookingObject }
  | { kind: 'not-found' }
  | { kind: 'too-early' }
  | { kind: 'invalid-arrival'; reason: 'required' | 'not-allowed' | 'out-of-range' }
  | { kind: 'slot-taken' }
  | { kind: 'expired' }
  | { kind: 'invalid-transition'; from: BookingStatus; to: BookingStatus };

// Everything happens in ONE transaction:
//  1. read the booking with the ownership filter (a booking that is not the caller's is "not found");
//  2. check the change against the lifecycle (canTransition), and that a job is not started before
//     its day (canStartOn);
//  3. write it only if the status is STILL the one that was read: the update is
//     `WHERE id = ? AND status = <the status that was read>`, so it is atomic. If somebody changed the
//     booking in between (for example the client cancelled while the provider accepted), no row is
//     updated and the answer is INVALID_TRANSITION, never a change that the lifecycle forbids.
export async function changeBookingStatus(
  user: { id: string; role: Role },
  id: string,
  to: RequestableStatus,
  arrivalAt?: Date,
): Promise<ChangeStatusResult> {
  // Before anything else: an answer that comes too late must not be accepted. Outside the
  // transaction, so the expiry is kept even though the answer is refused.
  await expireRequests({ id, ...ownBookings(user) });

  return prisma.$transaction(async (tx): Promise<ChangeStatusResult> => {
    const current = await tx.booking.findFirst({
      where: { id, ...ownBookings(user) },
      select: { status: true, scheduledAt: true, urgent: true, providerId: true },
    });
    if (!current) return { kind: 'not-found' };

    if (current.status === 'EXPIRED' && (to === 'ACCEPTED' || to === 'DECLINED')) {
      return { kind: 'expired' };
    }

    if (!canTransition(current.status, to, user.role)) {
      return { kind: 'invalid-transition', from: current.status, to };
    }

    if (to === 'IN_PROGRESS' && !canStartOn(current.scheduledAt, new Date())) {
      return { kind: 'too-early' };
    }

    // Accepting an urgent request: the provider says when they arrive, and that becomes the time of the
    // booking. Nobody else has an arrival time.
    const now = new Date();
    if (arrivalAt !== undefined && !(to === 'ACCEPTED' && current.urgent)) {
      return { kind: 'invalid-arrival', reason: 'not-allowed' };
    }
    if (to === 'ACCEPTED' && current.urgent) {
      if (arrivalAt === undefined) return { kind: 'invalid-arrival', reason: 'required' };
      if (
        arrivalAt.getTime() < now.getTime() ||
        arrivalAt.getTime() > now.getTime() + ARRIVAL_MAX_MS
      ) {
        return { kind: 'invalid-arrival', reason: 'out-of-range' };
      }
      // The provider must be free at the time they give: the same rule as a booking made on a slot. The
      // provider is locked, then the bookings are read with a LOCKING read (it sees what other
      // transactions have committed, unlike the plain read above), so two urgent requests accepted at
      // the same moment for the same time are handled one after the other. An urgent request that is
      // still waiting has no slot, so it does not hold one.
      await tx.$queryRaw`SELECT id FROM provider_profiles WHERE id = ${current.providerId} FOR UPDATE`;
      const start = slotStart(arrivalAt);
      const end = new Date(start.getTime() + SLOT_MS);
      const taken = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM bookings
        WHERE providerId = ${current.providerId}
          AND id <> ${id}
          AND status IN ('PENDING', 'ACCEPTED', 'IN_PROGRESS')
          AND scheduledAt >= ${start} AND scheduledAt < ${end}
          AND NOT (urgent = 1 AND status = 'PENDING')
        FOR UPDATE`;
      if (taken.length > 0) return { kind: 'slot-taken' };
    }

    // The date of the moment, for the three changes that have one (the table of the contract).
    const data: Prisma.BookingUpdateManyMutationInput = { status: to };
    if (to === 'ACCEPTED') data.acceptedAt = now;
    if (to === 'ACCEPTED' && current.urgent) data.scheduledAt = arrivalAt;
    if (to === 'IN_PROGRESS') data.startedAt = now;
    if (to === 'COMPLETED') data.completedAt = now;

    const changed = await tx.booking.updateMany({
      where: { id, status: current.status },
      data,
    });
    if (changed.count === 0) {
      // Somebody changed the booking after it was read. A plain read would still show the old status
      // (REPEATABLE READ), so the current one is read with a locking read, and `from` tells the truth.
      const locked = await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT status FROM bookings WHERE id = ${id} FOR UPDATE`;
      return { kind: 'invalid-transition', from: locked[0]?.status ?? current.status, to };
    }

    const row = await tx.booking.findUniqueOrThrow({
      where: { id },
      select: bookingWithPartiesSelect,
    });
    // The other party is told in the same transaction: no change without its notification.
    await notifyStatusChanged(tx, row, to);
    return { kind: 'updated', booking: serializeBooking(row) };
  });
}
