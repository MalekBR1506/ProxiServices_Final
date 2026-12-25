import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { chatClosed } from '@/lib/chat/responses';
import { pingTyping } from '@/lib/chat/typing';
import { bookingIdSchema } from '@/lib/validation/booking';

// The booking's client or provider is typing a message. Answers 200 { ok }; anybody else gets 404, and
// 409 CHAT_CLOSED when nothing can be sent. See docs/api-contract.md, "Typing".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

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
