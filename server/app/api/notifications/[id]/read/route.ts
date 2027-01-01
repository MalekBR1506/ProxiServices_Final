import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { markNotificationRead } from '@/lib/notification/read';
import { notificationIdSchema } from '@/lib/validation/notification';

// Its recipient: marks one notification as read. Calling it again changes nothing and keeps the first
// readAt. A notification that does not exist or belongs to somebody else gets the same 404.
// Answers 200 { notification }. See docs/api-contract.md, "Mark one as read".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const notFound = () =>
    authJson({ error: { code: 'NOT_FOUND', message: 'Notification not found.' } }, 404);

  const id = notificationIdSchema.safeParse((await context.params).id);
  if (!id.success) return notFound();

  const notification = await markNotificationRead(auth.user.id, id.data);
  if (!notification) return notFound();

  return authJson({ notification }, 200);
}
