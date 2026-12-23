import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireRole, requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { createPost, listPosts } from '@/lib/portfolio/posts';
import { postNotFound, providerNotApproved } from '@/lib/portfolio/responses';
import { readPostUpload } from '@/lib/portfolio/upload';
import { profileNotFound } from '@/lib/providers/responses';
import { listPostsQuerySchema } from '@/lib/validation/portfolio';

// Provider route: publish a "Réalisation" (docs/api-contract.md, "Portfolio posts"). multipart/form-data
// with the text field "text" (1 to 500 characters), 1 to 6 file fields "photo" (JPEG, PNG or WebP, 2 MB
// each) and an optional text field "bookingId" (one of the provider's COMPLETED bookings). Answers 201
// { post }. Errors: 400 VALIDATION_ERROR (fields.text, fields.photo, fields.bookingId), 401,
// 403 FORBIDDEN (not a provider, or a provider who is not APPROVED), 404 (no profile), 413
// FILE_TOO_LARGE, 415 UNSUPPORTED_FILE_TYPE.
export async function POST(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const upload = await readPostUpload(request);
  if (!upload.ok) return upload.response;

  const result = await createPost(
    auth.user.id,
    upload.input,
    upload.photos,
    new URL(request.url).origin,
  );
  switch (result.kind) {
    case 'created':
      return authJson({ post: result.post }, 201);
    case 'no-profile':
      return profileNotFound();
    case 'not-approved':
      return providerNotApproved();
    case 'bad-booking':
      return validationErrorResponse({ bookingId: 'Must be one of your completed jobs' });
  }
}

// Logged-in route: the posts of one provider, newest first, paged (`providerId` is required; `page`
// and `limit`, 20 by default and 50 at most). Answers 200 { items, page, limit, total }.
//  - 400 VALIDATION_ERROR, 401.
//  - 404: the provider does not exist or is not APPROVED (the owner always sees their own).
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = listPostsQuerySchema.safeParse(params);
  if (!query.success) return validationError(query.error);

  const page = await listPosts(auth.user.id, query.data.providerId, query.data);
  if (page === null) return postNotFound();
  return authJson(page, 200);
}
