import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { markMessagesRead } from '@/lib/chat/read';
import { bookingIdSchema } from '@/lib/validation/booking';

// The booking's client or provider opened the chat: the messages of the other party are read. Answers
// 200 { updated }; anybody else gets 404. See docs/api-contract.md, "Mark the messages as read".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const updated = await markMessagesRead(auth.user, id.data);
  return updated === null ? bookingNotFound() : authJson({ updated }, 200);
}
