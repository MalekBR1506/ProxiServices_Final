import { validationError } from '@/lib/api-error';
import { getDaySlots, TIME_ZONE } from '@/lib/booking/slots';
import { prisma } from '@/lib/prisma';
import { listedWhere } from '@/lib/search/listed';
import { providerIdSchema } from '@/lib/validation/admin';
import { slotsQuerySchema } from '@/lib/validation/slots';

// Public route (no login, like the page of a provider): ALL the 30-minute slots of one provider on one
// day, each "free" or "busy". Answers 200 { providerId, date, timeZone, slots: [{ start, end, status }] } with ISO 8601 UTC strings,
// or 404 NOT_FOUND when the id does not exist or the provider is not listed (the same answer as
// GET /api/providers/{id}). See docs/api-contract.md, "Free slots of a provider".
//  - 400 VALIDATION_ERROR: `date` is missing or is not a real date like 2026-12-20.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const query = slotsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return noStore(validationError(query.error));

  const id = providerIdSchema.safeParse((await context.params).id);
  const provider = id.success
    ? await prisma.providerProfile.findFirst({
        where: { id: id.data, ...listedWhere },
        select: { id: true },
      })
    : null;
  if (provider === null) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Provider not found.' } },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const slots = await getDaySlots(provider.id, query.data.date);
  return Response.json(
    {
      providerId: provider.id,
      date: query.data.date,
      timeZone: TIME_ZONE,
      slots: slots.map((slot) => ({
        start: slot.start.toISOString(),
        end: slot.end.toISOString(),
        status: slot.status,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

// The answer depends on the clock (a slot that has started is gone): it is never cached.
function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
