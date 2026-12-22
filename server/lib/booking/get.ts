import type { Role } from '@/app/generated/prisma/client';
import {
  bookingPhotosSelect,
  serializeJobPhoto,
  type JobPhotoObject,
} from '@/lib/job-photos/service';
import { prisma } from '@/lib/prisma';

import { ownBookings } from './access';
import { bookingSelect, serializeBooking, type BookingObject } from './serialize';

// One booking of the caller (docs/api-contract.md, "Get one booking"). The id and the ownership are
// checked in ONE query: a booking that does not exist and a booking that belongs to somebody else
// both give null, so the route can not tell them apart (and neither can the caller).
// The detail also has the before / after photos of the job (docs/api-contract.md, "Job photos"): both
// parties see them, public or not.
export async function getBooking(
  user: { id: string; role: Role },
  id: string,
): Promise<(BookingObject & { photos: JobPhotoObject[] }) | null> {
  const row = await prisma.booking.findFirst({
    where: { id, ...ownBookings(user) },
    select: { ...bookingSelect, photos: bookingPhotosSelect },
  });
  return row ? { ...serializeBooking(row), photos: row.photos.map(serializeJobPhoto) } : null;
}
