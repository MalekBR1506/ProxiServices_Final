import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { ownBookings } from '@/lib/booking/access';
import { expireRequests } from '@/lib/booking/expire';
import { withNoStore } from '@/lib/booking/responses';
import { listNotifications } from '@/lib/notification/list';
import { listNotificationsQuerySchema } from '@/lib/validation/notification';

// Any logged in user: their own notifications, newest first, with the number of unread ones.
// Answers 200 { items, page, limit, total, unreadCount }.
// See docs/api-contract.md, "List my notifications".
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const parsed = listNotificationsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  // First, so that the BOOKING_EXPIRED of a due request is in the list even if no booking was read.
  await expireRequests(ownBookings(auth.user));

  return authJson(await listNotifications(auth.user.id, parsed.data), 200);
}
