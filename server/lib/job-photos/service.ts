import type { BookingStatus, JobPhotoKind, Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { deleteFile, saveFile } from '@/lib/storage';

// Before / after photos of a job (docs/api-contract.md, "Job photos"). Only the provider of the
// booking adds, deletes or publishes them, and only while the job is IN_PROGRESS or after it is
// COMPLETED. The files go through lib/storage.ts (folder "jobs"), like the profile photos.
//
// Privacy: a photo can show the inside of a client's home. It is private by default (isPublic false):
// only the client and the provider of the booking see it (and an admin who handles a report about the
// booking). It is shown on the public provider profile only after the provider made it public.

// At most this many photos per booking (before and after together).
export const MAX_JOB_PHOTOS = 3;
// About 2 MB, like the profile photo. The app sends a 1280 px JPEG, far below this.
export const JOB_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const JOB_PHOTO_FOLDER = 'jobs';
// The statuses in which the provider can add, delete or publish a photo.
export const PHOTO_STATUSES: readonly BookingStatus[] = ['IN_PROGRESS', 'COMPLETED'];

export const jobPhotoSelect = {
  id: true,
  url: true,
  kind: true,
  isPublic: true,
  createdAt: true,
} satisfies Prisma.JobPhotoSelect;

type JobPhotoRow = Prisma.JobPhotoGetPayload<{ select: typeof jobPhotoSelect }>;

export type JobPhotoObject = {
  id: string;
  url: string;
  kind: JobPhotoKind;
  isPublic: boolean;
  createdAt: string;
};

export function serializeJobPhoto(row: JobPhotoRow): JobPhotoObject {
  return {
    id: row.id,
    url: row.url,
    kind: row.kind,
    isPublic: row.isPublic,
    createdAt: row.createdAt.toISOString(),
  };
}

// Oldest first: "before" photos are usually taken first.
export const PHOTO_ORDER = [{ createdAt: 'asc' }, { id: 'asc' }] as const;

// What can stop a change: no such booking, not the caller's job, or the wrong status.
export type Refusal = { kind: 'not-found' } | { kind: 'forbidden' } | { kind: 'wrong-status' };

type Access = { ok: true } | { ok: false; refusal: Refusal };

// The rules, from a booking read with its provider's user id. Pure, so the routes and the transaction
// check the same thing.
export function checkAccess(
  booking: { status: BookingStatus; provider: { userId: string } } | null,
  userId: string,
): Access {
  if (booking === null) return { ok: false, refusal: { kind: 'not-found' } };
  if (booking.provider.userId !== userId) return { ok: false, refusal: { kind: 'forbidden' } };
  if (!PHOTO_STATUSES.includes(booking.status)) {
    return { ok: false, refusal: { kind: 'wrong-status' } };
  }
  return { ok: true };
}

const accessSelect = {
  status: true,
  provider: { select: { userId: true } },
  _count: { select: { photos: true } },
} satisfies Prisma.BookingSelect;

export type AddResult = { kind: 'created'; photo: JobPhotoObject } | Refusal | { kind: 'too-many' };

// Adds one photo. The checks run once before the file is stored (nothing is stored for a refused
// request), then again inside a transaction that locks the booking row, so two uploads at the same
// moment can not make a fourth photo. If the photo can not be written, the stored file is deleted.
export async function addJobPhoto(
  userId: string,
  bookingId: string,
  input: { kind: JobPhotoKind; bytes: Uint8Array; contentType: string; origin: string },
): Promise<AddResult> {
  const before = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: accessSelect,
  });
  const access = checkAccess(before, userId);
  if (!access.ok) return access.refusal;
  if (before !== null && before._count.photos >= MAX_JOB_PHOTOS) return { kind: 'too-many' };

  const { url } = await saveFile({
    folder: JOB_PHOTO_FOLDER,
    bytes: input.bytes,
    contentType: input.contentType,
    origin: input.origin,
  });

  let result: AddResult;
  try {
    result = await prisma.$transaction(async (tx): Promise<AddResult> => {
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: accessSelect,
      });
      const again = checkAccess(booking, userId);
      if (!again.ok) return again.refusal;
      if (booking !== null && booking._count.photos >= MAX_JOB_PHOTOS) return { kind: 'too-many' };
      const row = await tx.jobPhoto.create({
        data: { bookingId, url, kind: input.kind },
        select: jobPhotoSelect,
      });
      return { kind: 'created', photo: serializeJobPhoto(row) };
    });
  } catch (error) {
    await deleteFile(url);
    throw error;
  }
  if (result.kind !== 'created') await deleteFile(url);
  return result;
}

// The photo, for a change: null when it does not exist or is not one of this booking.
function findPhoto(bookingId: string, photoId: string) {
  return prisma.jobPhoto.findFirst({ where: { id: photoId, bookingId }, select: { url: true } });
}

export type ChangeResult = Refusal | { kind: 'photo-not-found' };

// Deletes one photo: the row, then the file.
export async function deleteJobPhoto(
  userId: string,
  bookingId: string,
  photoId: string,
): Promise<{ kind: 'deleted' } | ChangeResult> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: accessSelect,
  });
  const access = checkAccess(booking, userId);
  if (!access.ok) return access.refusal;
  const photo = await findPhoto(bookingId, photoId);
  if (photo === null) return { kind: 'photo-not-found' };

  await prisma.jobPhoto.delete({ where: { id: photoId } });
  await deleteFile(photo.url);
  return { kind: 'deleted' };
}

// Makes one photo public (shown in the "Réalisations" of the public provider profile) or private.
export async function setJobPhotoPublic(
  userId: string,
  bookingId: string,
  photoId: string,
  isPublic: boolean,
): Promise<{ kind: 'updated'; photo: JobPhotoObject } | ChangeResult> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: accessSelect,
  });
  const access = checkAccess(booking, userId);
  if (!access.ok) return access.refusal;
  const photo = await findPhoto(bookingId, photoId);
  if (photo === null) return { kind: 'photo-not-found' };

  const row = await prisma.jobPhoto.update({
    where: { id: photoId },
    data: { isPublic },
    select: jobPhotoSelect,
  });
  return { kind: 'updated', photo: serializeJobPhoto(row) };
}

// The photos of a booking, for its detail (the client and the provider of the booking, already
// checked by the caller) and for the admin report view.
export const bookingPhotosSelect = {
  select: jobPhotoSelect,
  orderBy: [...PHOTO_ORDER],
} satisfies Prisma.Booking$photosArgs;

// ---------- Portfolio ("Réalisations") ----------

// How many public photos the public provider page shows, newest first.
export const PORTFOLIO_SIZE = 12;
// How many of their own photos the provider sees on "Mes réalisations", newest first.
export const MY_PHOTOS_LIMIT = 60;

export type PortfolioPhoto = { id: string; url: string; kind: JobPhotoKind; createdAt: string };

// The PUBLIC photos of the jobs of a provider, for the public provider page. Only `isPublic: true`
// photos are read, and only the fields a stranger may see (no booking, no client).
export async function providerPortfolio(providerId: string): Promise<PortfolioPhoto[]> {
  const rows = await prisma.jobPhoto.findMany({
    where: { isPublic: true, booking: { providerId } },
    select: { id: true, url: true, kind: true, createdAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: PORTFOLIO_SIZE,
  });
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    kind: row.kind,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type MyJobPhoto = JobPhotoObject & {
  booking: { id: string; serviceTitle: string | null; completedAt: string | null };
};

// Every photo of the jobs of the logged-in provider, public or not, newest first: "Mes réalisations",
// where they choose which ones are public. Found from the user, never from an id of the request.
export async function myJobPhotos(userId: string): Promise<MyJobPhoto[]> {
  const rows = await prisma.jobPhoto.findMany({
    where: { booking: { provider: { userId } } },
    select: {
      ...jobPhotoSelect,
      booking: { select: { id: true, completedAt: true, service: { select: { title: true } } } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: MY_PHOTOS_LIMIT,
  });
  return rows.map((row) => ({
    ...serializeJobPhoto(row),
    booking: {
      id: row.booking.id,
      serviceTitle: row.booking.service?.title ?? null,
      completedAt: row.booking.completedAt?.toISOString() ?? null,
    },
  }));
}
