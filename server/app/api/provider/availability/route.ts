import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { getAvailability, replaceAvailability } from '@/lib/providers/availability';
import { profileNotFound, withNoStore } from '@/lib/providers/responses';
import { availabilitySchema } from '@/lib/validation/availability';

// Provider route: the weekly opening hours of the logged-in provider. Answers 200 { availability },
// sorted by weekday. The provider is found from the token. See docs/api-contract.md,
// "Provider availability".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const result = await getAvailability(auth.user.id);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ availability: result.availability }, 200);
}

// Provider route: replaces the whole week in one transaction. Answers 200 { availability } (the new
// week). An empty list clears the week.
//  - 400 VALIDATION_ERROR: a weekday outside 0-6 or used twice, a time outside 0-1440, a start that is
//    not before the end, or a body that is not a JSON object with a list `availability`.
export async function PUT(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = availabilitySchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await replaceAvailability(auth.user.id, parsed.data);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ availability: result.availability }, 200);
}
