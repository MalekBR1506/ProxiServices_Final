import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound, withNoStore } from '@/lib/booking/responses';
import { photoNotFound, refused } from '@/lib/job-photos/responses';
import { deleteJobPhoto, setJobPhotoPublic } from '@/lib/job-photos/service';
import { bookingIdSchema } from '@/lib/validation/booking';
import { jobPhotoPublishSchema } from '@/lib/validation/job-photo';

// Provider routes on one photo of a job (docs/api-contract.md, "Job photos"). Only the provider of the
// booking, while it is IN_PROGRESS or COMPLETED.
//   PATCH  { "isPublic": true | false } -> 200 { photo }: shown or not in the "Réalisations" of the
//          public provider profile.
//   DELETE -> 200 { deleted: true }: the photo and its file are removed.
// Errors: 400 VALIDATION_ERROR (PATCH body), 401, 403 FORBIDDEN, 404 NOT_FOUND (no such booking, or
// the photo is not one of this booking), 409 PHOTOS_NOT_ALLOWED.

type Context = { params: Promise<{ id: string; photoId: string }> };

async function readIds(context: Context) {
  const params = await context.params;
  const bookingId = bookingIdSchema.safeParse(params.id);
  const photoId = bookingIdSchema.safeParse(params.photoId);
  return bookingId.success && photoId.success
    ? { bookingId: bookingId.data, photoId: photoId.data }
    : null;
}

export async function PATCH(request: Request, context: Context) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const ids = await readIds(context);
  if (ids === null) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = jobPhotoPublishSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await setJobPhotoPublic(
    auth.user.id,
    ids.bookingId,
    ids.photoId,
    parsed.data.isPublic,
  );
  switch (result.kind) {
    case 'updated':
      return authJson({ photo: result.photo }, 200);
    case 'photo-not-found':
      return photoNotFound();
    default:
      return refused(result);
  }
}

export async function DELETE(request: Request, context: Context) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const ids = await readIds(context);
  if (ids === null) return bookingNotFound();

  const result = await deleteJobPhoto(auth.user.id, ids.bookingId, ids.photoId);
  switch (result.kind) {
    case 'deleted':
      return authJson({ deleted: true }, 200);
    case 'photo-not-found':
      return photoNotFound();
    default:
      return refused(result);
  }
}
