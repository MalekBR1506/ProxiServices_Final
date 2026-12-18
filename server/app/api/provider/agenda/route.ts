import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { getAgenda } from '@/lib/booking/agenda';
import { withNoStore } from '@/lib/providers/responses';
import { agendaQuerySchema } from '@/lib/validation/agenda';

// Provider route (read only): the bookings of the logged-in provider for one calendar month in Tunis,
// grouped by day. Answers 200 { month, timeZone, days: [{ date, count, bookings }] }, with only the
// days that have a booking. See docs/api-contract.md, "Provider agenda".
//  - 400 VALIDATION_ERROR: `month` is missing or is not a month like 2026-12 (`fields.month`).
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const query = agendaQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return withNoStore(validationError(query.error));

  return authJson(await getAgenda(auth.user.id, query.data.month), 200);
}
