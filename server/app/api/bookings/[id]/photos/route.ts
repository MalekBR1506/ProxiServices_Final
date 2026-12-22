import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { refused, tooManyPhotos } from '@/lib/job-photos/responses';
import { addJobPhoto, JOB_PHOTO_MAX_BYTES } from '@/lib/job-photos/service';
import { readPhotoUpload } from '@/lib/media/upload';
import { bookingIdSchema } from '@/lib/validation/booking';
import { jobPhotoKindSchema } from '@/lib/validation/job-photo';

// Provider route: add one before / after photo to a job (docs/api-contract.md, "Job photos").
// multipart/form-data with a file field "photo" (JPEG, PNG or WebP, 2 MB at most) and a text field
// "kind" (BEFORE or AFTER). The photo is private (isPublic false). Answers 201 { photo }.
// Errors: 400 VALIDATION_ERROR (fields.photo, fields.kind), 401, 403 FORBIDDEN (a client, an admin, or
// not the provider of this booking), 404 NOT_FOUND (no such booking), 409 PHOTOS_NOT_ALLOWED (the
// booking is not IN_PROGRESS or COMPLETED), 409 TOO_MANY_PHOTOS (3 already), 413 FILE_TOO_LARGE,
// 415 UNSUPPORTED_FILE_TYPE. The type is read from the content of the file, not from its name.
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const upload = await readPhotoUpload(request, JOB_PHOTO_MAX_BYTES);
  if (!upload.ok) return upload.response;

  const kind = jobPhotoKindSchema.safeParse({ kind: upload.form.get('kind') ?? undefined });
  if (!kind.success) return validationError(kind.error);

  const result = await addJobPhoto(auth.user.id, id.data, {
    kind: kind.data.kind,
    bytes: upload.bytes,
    contentType: upload.contentType,
    origin: new URL(request.url).origin,
  });
  switch (result.kind) {
    case 'created':
      return authJson({ photo: result.photo }, 201);
    case 'too-many':
      return tooManyPhotos();
    default:
      return refused(result);
  }
}
