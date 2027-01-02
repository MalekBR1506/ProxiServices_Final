import { validationError } from '@/lib/api-error';
import { getFreeTimes } from '@/lib/booking/free-times';
import { TIME_ZONE } from '@/lib/booking/slots';
import { prisma } from '@/lib/prisma';
import { listedWhere } from '@/lib/search/listed';
import { providerIdSchema } from '@/lib/validation/admin';
import { freeTimesQuerySchema } from '@/lib/validation/free-times';

// Public route (no login, like the page of a provider): when a job of a given length can START on one
// day, taking the other jobs and the travel between them into account. Any minute can be a start, not
// only the 30-minute slots of /slots. Answers 200 { providerId, date, timeZone, durationMin,
// travelToMin, travelFallback, windows: [{ earliestStart, latestStart }] } (ISO 8601 UTC strings): the
// job can start at any minute from `earliestStart` to `latestStart`. 404 NOT_FOUND when the id does
// not exist or the provider is not listed; 400 VALIDATION_ERROR for a bad `date`, `durationMin`,
// `latitude` or `longitude`. See docs/api-contract.md, "Free times of a provider".
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const query = freeTimesQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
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

  const { date, durationMin, latitude, longitude } = query.data;
  const times = await getFreeTimes(provider.id, date, {
    durationMin,
    place: latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null,
  });
  if (times === null) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Provider not found.' } },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return Response.json(
    {
      providerId: times.providerId,
      date: times.date,
      timeZone: TIME_ZONE,
      durationMin: times.durationMin,
      travelToMin: times.travelToMin,
      travelFallback: times.travelFallback,
      windows: times.windows.map((window) => ({
        earliestStart: window.earliestStart.toISOString(),
        latestStart: window.latestStart.toISOString(),
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

// The answer depends on the clock and on the agenda: it is never cached.
function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
