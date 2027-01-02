import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { setClientBlocked } from '@/lib/chat/block';
import { bookingIdSchema } from '@/lib/validation/booking';

// Provider route (R36): block or unblock the client of one of your bookings in the chat. The block is on
// the conversation of the two of you, so it covers all your bookings with that client. A blocked client
// can read the messages but gets 403 CHAT_BLOCKED when writing. No request body. To report the client
// too, the app calls POST /api/reports with the booking. See docs/api-contract.md, "Block a client from
// the chat".

type Context = { params: Promise<{ id: string }> };

async function handle(request: Request, context: Context, blocked: boolean) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const result = await setClientBlocked(auth.user, id.data, blocked);
  if (result.kind === 'not-found') return bookingNotFound();
  return authJson({ blocked: result.blocked }, 200);
}

// Block: answers 200 { blocked: true }, also when the client was already blocked.
export function POST(request: Request, context: Context) {
  return handle(request, context, true);
}

// Unblock: answers 200 { blocked: false }, also when the client was not blocked.
export function DELETE(request: Request, context: Context) {
  return handle(request, context, false);
}
