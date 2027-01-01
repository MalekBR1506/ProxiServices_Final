import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { markAllNotificationsRead } from '@/lib/notification/read';

// Any logged in user: marks all their unread notifications as read. Answers 200 { updated }, the
// number that were unread. See docs/api-contract.md, "Mark all as read".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  return authJson({ updated: await markAllNotificationsRead(auth.user.id) }, 200);
}
