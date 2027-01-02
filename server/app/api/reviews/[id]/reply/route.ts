import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { withNoStore } from '@/lib/booking/responses';
import { editReply, replyToReview, type ReplyResult } from '@/lib/review/reply';
import {
  replyAlreadyExists,
  replyEditExpired,
  replyNotFound,
  replySaved,
  reviewNotFound,
} from '@/lib/review/responses';
import { bookingIdSchema } from '@/lib/validation/booking';
import { replyReviewSchema } from '@/lib/validation/review';

// Provider routes: reply to a review of theirs, and change the reply. Both answer { review }.
//  - 404: the review does not exist or is not about the caller (the same answer for both).
// POST (the first reply, 201):
//  - 409 REPLY_ALREADY_EXISTS: a review has at most one reply.
// PATCH (200):
//  - 409 REPLY_NOT_FOUND: there is no reply to change yet.
//  - 409 REPLY_EDIT_EXPIRED: the reply can be changed for 24 hours after the first one.
// See docs/api-contract.md, "Reply to a review".
type Context = { params: Promise<{ id: string }> };

type Provider = { id: string; role: 'PROVIDER' };

// What both routes do once the caller is a logged-in provider (each route checks that first).
async function handle(
  request: Request,
  context: Context,
  user: Provider,
  run: (user: Provider, reviewId: string, reply: string) => Promise<ReplyResult>,
  success: 200 | 201,
): Promise<Response> {
  // An id that is empty or too long can not exist.
  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return reviewNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = replyReviewSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await run(user, id.data, parsed.data.reply);
  switch (result.kind) {
    case 'saved':
      return replySaved(result.review, success);
    case 'not-found':
      return reviewNotFound();
    case 'already-replied':
      return replyAlreadyExists();
    case 'no-reply':
      return replyNotFound();
    case 'edit-expired':
      return replyEditExpired();
  }
}

export async function POST(request: Request, context: Context) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  return handle(request, context, { id: auth.user.id, role: 'PROVIDER' }, replyToReview, 201);
}

export async function PATCH(request: Request, context: Context) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  return handle(request, context, { id: auth.user.id, role: 'PROVIDER' }, editReply, 200);
}
