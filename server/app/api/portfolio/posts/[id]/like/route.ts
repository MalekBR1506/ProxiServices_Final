import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { setLike, type LikeResult } from '@/lib/portfolio/reactions';
import { postNotFound } from '@/lib/portfolio/responses';
import { bookingIdSchema } from '@/lib/validation/booking';

// Logged-in routes (any role): like and unlike a post. One like per user per post; both calls are
// idempotent and answer 200 { liked, likeCount }. 401, 404 (no such post, or the provider is not public).
async function answer(
  request: Request,
  context: { params: Promise<{ id: string }> },
  liked: boolean,
): Promise<Response> {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return postNotFound();

  const result: LikeResult = await setLike(auth.user.id, id.data, liked);
  if (result.kind === 'not-found') return postNotFound();
  return authJson({ liked: result.liked, likeCount: result.likeCount }, 200);
}

export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return answer(request, context, true);
}

export function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return answer(request, context, false);
}
