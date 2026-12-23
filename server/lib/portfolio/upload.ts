import { validationError, validationErrorResponse } from '@/lib/api-error';
import { detectImageType } from '@/lib/media/image-type';
import { fileTooLarge, unsupportedFileType } from '@/lib/media/upload';
import { createPostSchema, type CreatePostInput } from '@/lib/validation/portfolio';

import type { PhotoInput } from './posts';
import { POST_PHOTO_MAX_BYTES, POST_PHOTOS_MAX, POST_PHOTOS_MIN } from './rules';

// Reading a new post from a multipart/form-data request: the text fields "text" and "bookingId" and
// 1 to 6 file fields "photo". Each photo is checked like the profile photo (lib/media/upload.ts): at
// most 2 MB, and a type read from the content of the file (JPEG, PNG or WebP), never from its name.

const ENVELOPE_BYTES = 64 * 1024;

export type PostUpload =
  { ok: true; input: CreatePostInput; photos: PhotoInput[] } | { ok: false; response: Response };

export async function readPostUpload(request: Request): Promise<PostUpload> {
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > POST_PHOTO_MAX_BYTES * POST_PHOTOS_MAX + ENVELOPE_BYTES) {
    return { ok: false, response: fileTooLarge(POST_PHOTO_MAX_BYTES) };
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return {
      ok: false,
      response: validationErrorResponse({
        photo: 'Send a multipart/form-data body with 1 to 6 photos',
      }),
    };
  }

  const text = form.get('text');
  const bookingId = form.get('bookingId');
  const parsed = createPostSchema.safeParse({
    text: typeof text === 'string' ? text : undefined,
    bookingId: typeof bookingId === 'string' ? bookingId : undefined,
  });
  if (!parsed.success) return { ok: false, response: validationError(parsed.error) };

  const files = form.getAll('photo').filter((value): value is File => value instanceof Blob);
  if (files.length < POST_PHOTOS_MIN || files.length > POST_PHOTOS_MAX) {
    return {
      ok: false,
      response: validationErrorResponse({
        photo: `Send ${POST_PHOTOS_MIN} to ${POST_PHOTOS_MAX} photos`,
      }),
    };
  }

  const photos: PhotoInput[] = [];
  for (const file of files) {
    if (file.size === 0) {
      return { ok: false, response: validationErrorResponse({ photo: 'A photo is empty' }) };
    }
    if (file.size > POST_PHOTO_MAX_BYTES) {
      return { ok: false, response: fileTooLarge(POST_PHOTO_MAX_BYTES) };
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const contentType = detectImageType(bytes);
    if (contentType === null) return { ok: false, response: unsupportedFileType() };
    photos.push({ bytes, contentType });
  }
  return { ok: true, input: parsed.data, photos };
}
