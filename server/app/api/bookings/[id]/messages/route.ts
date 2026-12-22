import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound, withNoStore } from '@/lib/booking/responses';
import { createMessage } from '@/lib/chat/create';
import { listMessages } from '@/lib/chat/list';
import { chatClosed } from '@/lib/chat/responses';
import { clearTyping, isOtherTyping } from '@/lib/chat/typing';
import { bookingIdSchema } from '@/lib/validation/booking';
import { createMessageSchema, listMessagesQuerySchema } from '@/lib/validation/message';

// The chat of a booking, for its two parties only: the client who created it and the provider it was
// sent to. Anybody else gets 404 NOT_FOUND, the same answer as for a booking that does not exist.
// See docs/api-contract.md, "Booking messages".

type Context = { params: Promise<{ id: string }> };

// Answers 200 { items, canSend, lastSeen, typing }, oldest first; ?after=<message id> for the newer ones only.
export async function GET(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const query = listMessagesQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return withNoStore(validationError(query.error));

  const result = await listMessages(auth.user, id.data, query.data.after);
  switch (result.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'unknown-after':
      return withNoStore(validationErrorResponse({ after: 'Must be a message of this booking' }));
    case 'found':
      return authJson(
        {
          items: result.items,
          canSend: result.canSend,
          lastSeen: result.lastSeen,
          typing: result.canSend && isOtherTyping(id.data, auth.user.id),
        },
        200,
      );
  }
}

// Send a message: { text, replyToId? }. Only while the booking is ACCEPTED or IN_PROGRESS (409 CHAT_CLOSED
// otherwise). Answers 201 { message }.
export async function POST(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createMessageSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const { text, replyToId } = parsed.data;
  const result = await createMessage(auth.user, id.data, text, replyToId);
  switch (result.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'closed':
      return chatClosed();
    case 'unknown-reply':
      return withNoStore(
        validationErrorResponse({ replyToId: 'Must be a message of this booking' }),
      );
    case 'created':
      clearTyping(id.data, auth.user.id);
      return authJson({ message: result.message }, 201);
  }
}
