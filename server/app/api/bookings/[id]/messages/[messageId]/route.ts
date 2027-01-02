import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound } from '@/lib/booking/responses';
import { hideMessage } from '@/lib/chat/hide';
import { bookingIdSchema } from '@/lib/validation/booking';

// Delete a message for the caller only. Answers 200 { ok: true }. A message of another booking, or a
// booking that is not the caller's, is 404. See docs/api-contract.md, "Delete a message for me".
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; messageId: string }> },
) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const params = await context.params;
  const id = bookingIdSchema.safeParse(params.id);
  const messageId = bookingIdSchema.safeParse(params.messageId);
  if (!id.success || !messageId.success) return bookingNotFound();

  if (!(await hideMessage(auth.user, id.data, messageId.data))) return bookingNotFound();
  return authJson({ ok: true }, 200);
}
