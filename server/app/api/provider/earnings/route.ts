import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { loadEarnings } from '@/lib/provider-earnings/load';
import { profileNotFound, withNoStore } from '@/lib/providers/responses';
import { earningsQuerySchema } from '@/lib/validation/earnings';

// Provider route: the jobs done and the money earned by the logged-in provider for a period (day, week,
// month or all, in Tunisia time), with the average per job and the last 6 months for the chart. The
// provider is found from the token. Answers 200 { period, from, jobs, pricedJobs, totalMillimes,
// averageMillimes, months }. See docs/api-contract.md, "Provider earnings".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const parsed = earningsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const earnings = await loadEarnings(auth.user.id, parsed.data.period);
  if (earnings === null) return profileNotFound();

  return authJson(
    {
      period: earnings.period,
      from: earnings.from,
      ...earnings.totals,
      months: earnings.months,
    },
    200,
  );
}
