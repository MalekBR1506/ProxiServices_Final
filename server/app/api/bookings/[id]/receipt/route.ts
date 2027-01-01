import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingNotFound, receiptNotReady } from '@/lib/booking/responses';
import { getReceipt } from '@/lib/booking/receipt';
import { bookingIdSchema } from '@/lib/validation/booking';

// Client or provider route: the receipt of a finished job, only for its two parties. Anybody else gets
// 404 (the same answer as for a booking that does not exist). A booking that is not COMPLETED gets 409
// RECEIPT_NOT_READY. Answers 200 { receipt }. See docs/api-contract.md, "Receipt of a finished job".
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const result = await getReceipt(auth.user, id.data);
  switch (result.kind) {
    case 'ok':
      return authJson({ receipt: result.receipt }, 200);
    case 'not-found':
      return bookingNotFound();
    case 'not-finished':
      return receiptNotReady();
  }
}
