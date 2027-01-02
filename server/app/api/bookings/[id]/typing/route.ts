import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { chatClosed } from '@/lib/chat/responses';
import { pingTyping } from '@/lib/chat/typing';
import { rateLimit, rateLimited } from '@/lib/rate-limit';
import { bookingIdSchema } from '@/lib/validation/booking';

// 60 signals per minute for each user: the app sends one every 3 seconds at most (20 a minute), so the
// limit is three times what a real chat needs. The typing state itself is in memory: fine for the demo.
const TYPING_RATE_LIMIT = { limit: 60, windowMs: 60 * 1000 };

// The booking's client or provider is typing a message. Answers 200 { ok }; anybody else gets 404, and
// 409 CHAT_CLOSED when nothing can be sent. See docs/api-contract.md, "Typing".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  // Before anything else is read: a refused signal costs nothing.
  const limited = rateLimit(`typing:${auth.user.id}`, TYPING_RATE_LIMIT);
  if (!limited.allowed) return rateLimited(limited.retryAfter);

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  switch (await pingTyping(auth.user, id.data)) {
    case 'not-found':
      return bookingNotFound();
    case 'closed':
      return chatClosed();
    case 'ok':
      return authJson({ ok: true }, 200);
  }
}
