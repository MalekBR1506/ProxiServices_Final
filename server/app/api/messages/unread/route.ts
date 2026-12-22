import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { unreadMessages } from '@/lib/chat/unread';

// The unread chat messages of the caller, per booking. Answers 200 { items: [{ bookingId, count }] }.
// See docs/api-contract.md, "Unread messages per booking".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  return authJson({ items: await unreadMessages(auth.user) }, 200);
}
