import { prisma } from '@/lib/prisma';
import { notifyEstimateRefused } from '@/lib/notifications';
import type { EstimateDecision } from '@/lib/validation/booking';

import { bookingWithPartiesSelect, serializeBooking, type BookingObject } from './serialize';

// The answer of the client to the estimated price of a booking (M35; docs/bookings.md, "Estimated price").

export type DecideEstimateResult =
  { kind: 'decided'; booking: BookingObject } | { kind: 'not-found' } | { kind: 'not-pending' };

// Only the client of the booking can answer, and only while the estimate waits (estimateStatus
// PENDING on an ACCEPTED booking). The write is `WHERE id = ? AND clientId = ? AND status = ACCEPTED
// AND estimateStatus = PENDING`, so two answers at the same time (or the client cancelling at the
// same moment) can not both win.
//  - CONFIRMED: the job can start.
//  - REFUSED: the booking is CANCELLED (the app shows "estimate refused") and the provider is told.
export function decideEstimate(
  clientId: string,
  id: string,
  decision: EstimateDecision,
): Promise<DecideEstimateResult> {
  return prisma.$transaction(async (tx): Promise<DecideEstimateResult> => {
    const current = await tx.booking.findFirst({
      where: { id, clientId },
      select: { id: true },
    });
    if (!current) return { kind: 'not-found' };

    const changed = await tx.booking.updateMany({
      where: { id, clientId, status: 'ACCEPTED', estimateStatus: 'PENDING' },
      data: {
        estimateStatus: decision,
        estimateDecidedAt: new Date(),
        ...(decision === 'REFUSED' ? { status: 'CANCELLED' } : {}),
      },
    });
    if (changed.count === 0) return { kind: 'not-pending' };

    const row = await tx.booking.findUniqueOrThrow({
      where: { id },
      select: bookingWithPartiesSelect,
    });
    if (decision === 'REFUSED') await notifyEstimateRefused(tx, row);
    return { kind: 'decided', booking: serializeBooking(row) };
  });
}
