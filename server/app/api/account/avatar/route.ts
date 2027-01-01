import { validationErrorResponse } from '@/lib/api-error';
import { AVATAR_MAX_BYTES, checkAvatar, removeAvatar, replaceAvatar } from '@/lib/account/avatar';
import { requireUser } from '@/lib/auth';
import { authJson, unauthenticated } from '@/lib/auth/responses';

// Private route: the logged-in user changes or removes their own profile photo (docs/api-contract.md,
// "Profile photo").
//   PUT    multipart/form-data with one file field "photo" (JPEG, PNG or WebP, 2 MB at most)
//          -> 200 { avatarUrl }
//   DELETE -> 200 { avatarUrl: null }
// Errors: 400 VALIDATION_ERROR (fields.photo: no file), 401 UNAUTHENTICATED, 413 FILE_TOO_LARGE,
// 415 UNSUPPORTED_FILE_TYPE. The type is read from the content of the file, not from its name.

// The multipart envelope (boundaries, headers of the part) adds a little to the size of the photo.
const ENVELOPE_BYTES = 16 * 1024;

function fileTooLarge(): Response {
  return authJson(
    { error: { code: 'FILE_TOO_LARGE', message: 'The photo must be 2 MB at most.' } },
    413,
  );
}

function unsupportedType(): Response {
  return authJson(
    { error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'The photo must be a JPEG, PNG or WebP.' } },
    415,
  );
}

export async function PUT(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) {
    return auth;
  }

  // Refuse a body that is clearly too big before reading it. A body sent without Content-Length (or
  // with a false one) is still read in memory by formData() before the size check below: today the
  // request limit of Vercel (4.5 MB) caps it. Read the stream with a limit if that ever changes.
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > AVATAR_MAX_BYTES + ENVELOPE_BYTES) {
    return fileTooLarge();
  }

  let photo: FormDataEntryValue | null;
  try {
    photo = (await request.formData()).get('photo');
  } catch {
    return validationErrorResponse({ photo: 'Send a multipart/form-data body with a photo' });
  }
  if (!(photo instanceof Blob) || photo.size === 0) {
    return validationErrorResponse({ photo: 'Required' });
  }
  if (photo.size > AVATAR_MAX_BYTES) {
    return fileTooLarge();
  }

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const check = checkAvatar(bytes);
  if (!check.ok) {
    return check.problem === 'too-large' ? fileTooLarge() : unsupportedType();
  }

  const avatarUrl = await replaceAvatar(auth.user.id, bytes, check.contentType);
  return avatarUrl === null ? unauthenticated() : authJson({ avatarUrl }, 200);
}

export async function DELETE(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) {
    return auth;
  }
  const found = await removeAvatar(auth.user.id);
  return found ? authJson({ avatarUrl: null }, 200) : unauthenticated();
}
