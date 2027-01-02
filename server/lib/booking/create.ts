import type { BookingStatus } from '@/app/generated/prisma/client';
import { placeOf } from '@/lib/geo';
import { prisma } from '@/lib/prisma';
import type { CreateBookingInput } from '@/lib/validation/booking';

import { notifyBookingRequested } from '@/lib/notifications';

import { expireRequests } from './expire';
import { bookingWithPartiesSelect, serializeBooking, type BookingObject } from './serialize';

// Creating a booking (docs/api-contract.md, "Create a booking"; the rules are in docs/bookings.md).

// A provider can not be booked twice at the same time while one of these bookings is still active.
// A DECLINED, CANCELLED or COMPLETED booking frees the slot.
export const BLOCKING_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'IN_PROGRESS',
] as const satisfies readonly BookingStatus[];

// The position of the job and the governorate and area derived from it (lib/geo, approximate near a
// border). Nothing when the client sent no position. The route already refused a point outside Tunisia.
function positionFields({ latitude, longitude }: CreateBookingInput) {
  if (latitude === undefined || longitude === undefined) return {};
  const place = placeOf({ latitude, longitude });
  return {
    latitude,
    longitude,
    governorate: place?.governorate ?? null,
    area: place?.area ?? null,
  };
}

export type CreateBookingResult =
  | { kind: 'created'; booking: BookingObject }
  | { kind: 'provider-not-found' }
  | { kind: 'service-not-found' }
  | { kind: 'slot-taken' };

// The check of the slot and the creation of the booking happen in ONE transaction, and the first
// thing it does is to lock the row of the provider (SELECT ... FOR UPDATE). Two clients who book the
// same provider at the same moment are therefore handled one after the other: the second one waits,
// then sees the booking of the first and gets SLOT_TAKEN. Without the lock, both could pass the
// check before either one creates its booking.
//
// The lock is taken first on purpose: the first plain read of a transaction fixes what it can see
// (MariaDB, REPEATABLE READ), so it must come after the wait.
//
// Only a provider that an admin APPROVED can be booked: a PENDING or SUSPENDED provider is "not
// found", like one that does not exist.
export async function createBooking(
  clientId: string,
  input: CreateBookingInput,
): Promise<CreateBookingResult> {
  // A request that has expired does not hold its slot any more.
  await expireRequests({ providerId: input.providerId, scheduledAt: input.scheduledAt });

  return prisma.$transaction(async (tx): Promise<CreateBookingResult> => {
    const providers = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM provider_profiles
      WHERE id = ${input.providerId} AND status = 'APPROVED'
      FOR UPDATE`;
    if (providers.length === 0) return { kind: 'provider-not-found' };

    if (input.serviceId !== undefined) {
      const service = await tx.service.findFirst({
        where: { id: input.serviceId, providerId: input.providerId },
        select: { id: true },
      });
      if (!service) return { kind: 'service-not-found' };
    }

    const taken = await tx.booking.findFirst({
      where: {
        providerId: input.providerId,
        scheduledAt: input.scheduledAt,
        status: { in: [...BLOCKING_STATUSES] },
      },
      select: { id: true },
    });
    if (taken) return { kind: 'slot-taken' };

    const created = await tx.booking.create({
      data: {
        clientId,
        providerId: input.providerId,
        serviceId: input.serviceId ?? null,
        scheduledAt: input.scheduledAt,
        address: input.address,
        ...positionFields(input),
        description: input.description,
        status: 'PENDING',
      },
      select: bookingWithPartiesSelect,
    });
    // The provider is told in the same transaction: no booking without its notification.
    await notifyBookingRequested(tx, created);
    return { kind: 'created', booking: serializeBooking(created) };
  });
}
