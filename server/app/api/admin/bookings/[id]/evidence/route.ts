import { getBookingEvidence } from '@/lib/admin/evidence';
import { warningFailed } from '@/lib/admin/warning-responses';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingIdSchema } from '@/lib/validation/booking';

function bookingNotFound(): Response {
  return withNoStore(
    authJson({ error: { code: 'NOT_FOUND', message: 'Booking not found.' } }, 404),
  );
}

// Admin route: everything an admin needs to decide a report about a booking (docs/api-contract.md,
// "Booking evidence"): the timeline, the chat, the reports, and the history of both people.
// 200 { evidence }, 401, 403 (not an admin), 404.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  try {
    const evidence = await getBookingEvidence(id.data);
    if (evidence === null) return bookingNotFound();
    return withNoStore(authJson({ evidence }, 200));
  } catch (error) {
    console.error('admin: the booking evidence failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(warningFailed());
  }
}
