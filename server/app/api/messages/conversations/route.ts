import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { listConversations } from '@/lib/chat/conversations';

// The conversations of the caller, the latest message first. Answers 200
// { items: [{ bookingId, name, serviceTitle, trade, lastMessage, unreadCount }] }. See docs/api-contract.md, "Conversations".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  return authJson({ items: await listConversations(auth.user) }, 200);
}
