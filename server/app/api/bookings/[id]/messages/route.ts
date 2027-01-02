import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound, withNoStore } from '@/lib/booking/responses';
import { createMessage } from '@/lib/chat/create';
import { listMessages } from '@/lib/chat/list';
import { bookingIdSchema } from '@/lib/validation/booking';
import { createMessageSchema, listMessagesQuerySchema } from '@/lib/validation/message';

// The chat of a booking, for its two parties only: the client who created it and the provider it was
// sent to. Anybody else gets 404 NOT_FOUND, the same answer as for a booking that does not exist.
// See docs/api-contract.md, "Booking messages".

type Context = { params: Promise<{ id: string }> };

// Answers 200 { items, canSend, blocked }, oldest first; ?after=<message id> for the newer ones only.
// `blocked`: the provider blocked the client from the chat (R36).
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
        { items: result.items, canSend: result.canSend, blocked: result.blocked },
        200,
      );
  }
}

// Send a message: { text }. Only while the booking is ACCEPTED or IN_PROGRESS (409 CHAT_CLOSED
// otherwise), and not by a client that the provider blocked (403 CHAT_BLOCKED, R36). Answers
// 201 { message }.
export async function POST(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createMessageSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createMessage(auth.user, id.data, parsed.data.text);
  switch (result.kind) {
    case 'not-found':
      return bookingNotFound();
    case 'closed':
      return authJson(
        {
          error: {
            code: 'CHAT_CLOSED',
            message: 'Messages can only be sent while the booking is accepted or in progress.',
          },
        },
        409,
      );
    case 'blocked':
      return authJson(
        {
          error: {
            code: 'CHAT_BLOCKED',
            message: 'The provider blocked you from this chat: you can read it but not write.',
          },
        },
        403,
      );
    case 'created':
      return authJson({ message: result.message }, 201);
  }
}
