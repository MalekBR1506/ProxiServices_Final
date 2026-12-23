import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { removeComment } from '@/lib/portfolio/reactions';
import { commentNotFound, notYours, postNotFound } from '@/lib/portfolio/responses';
import { bookingIdSchema } from '@/lib/validation/booking';

// Logged-in route: removes a comment (soft delete). The author removes their own; the provider who owns
// the post hides any comment on it. Answers 200 { removed: true }, 401, 403 (anyone else), 404.
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; commentId: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const params = await context.params;
  const id = bookingIdSchema.safeParse(params.id);
  if (!id.success) return postNotFound();
  const commentId = bookingIdSchema.safeParse(params.commentId);
  if (!commentId.success) return commentNotFound();

  const result = await removeComment(auth.user.id, id.data, commentId.data);
  switch (result.kind) {
    case 'removed':
      return authJson({ removed: true }, 200);
    case 'forbidden':
      return notYours();
    case 'not-found':
      return commentNotFound();
  }
}
