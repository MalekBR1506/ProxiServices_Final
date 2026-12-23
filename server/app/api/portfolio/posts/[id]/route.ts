import { requireRole, requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { deletePost, getPost } from '@/lib/portfolio/posts';
import { notYours, postNotFound } from '@/lib/portfolio/responses';
import { bookingIdSchema } from '@/lib/validation/booking';

// Logged-in route: one post with its photos, counts and `likedByMe`. Answers 200 { post }, 401, or 404
// (no such post, or the provider is not public).
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return postNotFound();

  const post = await getPost(auth.user.id, id.data);
  if (post === null) return postNotFound();
  return authJson({ post }, 200);
}

// Provider route: deletes a post, with its photos, likes and comments. Only the provider who wrote it.
// Answers 200 { deleted: true }, 401, 403 (a client, an admin, or another provider), 404.
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return postNotFound();

  const result = await deletePost(auth.user.id, id.data);
  switch (result.kind) {
    case 'deleted':
      return authJson({ deleted: true }, 200);
    case 'forbidden':
      return notYours();
    case 'not-found':
      return postNotFound();
  }
}
