import { validationErrorResponse } from '@/lib/api-error';
import { authJson } from '@/lib/auth/responses';

import { detectImageType, type ImageType } from './image-type';

// Reading one photo from a multipart/form-data request, with the same checks as the profile photo
// (app/api/account/avatar/route.ts): the file field "photo", at most `maxBytes`, and a type read from
// the content of the file (JPEG, PNG or WebP), never from its name or the Content-Type of the phone.

// The multipart envelope (boundaries, headers of the parts) adds a little to the size of the photo.
const ENVELOPE_BYTES = 16 * 1024;

export function fileTooLarge(maxBytes: number): Response {
  const megabytes = Math.round(maxBytes / (1024 * 1024));
  return authJson(
    { error: { code: 'FILE_TOO_LARGE', message: `The photo must be ${megabytes} MB at most.` } },
    413,
  );
}

export function unsupportedFileType(): Response {
  return authJson(
    { error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'The photo must be a JPEG, PNG or WebP.' } },
    415,
  );
}

export type PhotoUpload =
  | { ok: true; bytes: Uint8Array; contentType: ImageType; form: FormData }
  | { ok: false; response: Response };

// The photo of the request, checked, with the whole form (for the other fields). On a problem, the
// answer to send: 400 VALIDATION_ERROR (fields.photo), 413 FILE_TOO_LARGE or 415 UNSUPPORTED_FILE_TYPE.
export async function readPhotoUpload(request: Request, maxBytes: number): Promise<PhotoUpload> {
  // Refuse a body that is clearly too big before reading it.
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > maxBytes + ENVELOPE_BYTES) {
    return { ok: false, response: fileTooLarge(maxBytes) };
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return {
      ok: false,
      response: validationErrorResponse({
        photo: 'Send a multipart/form-data body with a photo',
      }),
    };
  }
  const photo = form.get('photo');
  if (!(photo instanceof Blob) || photo.size === 0) {
    return { ok: false, response: validationErrorResponse({ photo: 'Required' }) };
  }
  if (photo.size > maxBytes) return { ok: false, response: fileTooLarge(maxBytes) };

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const contentType = detectImageType(bytes);
  if (contentType === null) return { ok: false, response: unsupportedFileType() };
  return { ok: true, bytes, contentType, form };
}
