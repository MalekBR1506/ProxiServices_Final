import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { addComment, listComments } from '@/lib/portfolio/reactions';
import { postNotFound, tooManyComments } from '@/lib/portfolio/responses';
import { bookingIdSchema } from '@/lib/validation/booking';
import { createCommentSchema, listCommentsQuerySchema } from '@/lib/validation/portfolio';

// Logged-in route: the comments of a post that were not removed, newest first, paged. Answers 200
// { items, page, limit, total }. Each item has `canDelete` (the author and the owner of the post).
// 400 VALIDATION_ERROR, 401, 404.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return postNotFound();

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = listCommentsQuerySchema.safeParse(params);
  if (!query.success) return validationError(query.error);

  const page = await listComments(auth.user.id, id.data, query.data);
  if (page === null) return postNotFound();
  return authJson(page, 200);
}

// Logged-in route (any role): comments a post. Body { text } (1 to 300 characters). Phone numbers and
// emails in the text are replaced by "***". Answers 201 { comment }. 400 VALIDATION_ERROR, 401, 404,
// 429 RATE_LIMITED (5 a minute and 30 an hour per user).
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return postNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;
  const parsed = createCommentSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  const result = await addComment(auth.user.id, id.data, parsed.data.text);
  switch (result.kind) {
    case 'created':
      return authJson({ comment: result.comment }, 201);
    case 'not-found':
      return postNotFound();
    case 'rate-limited':
      return tooManyComments();
  }
}
