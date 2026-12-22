import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { endMyPause, getMyPause, startMyPause } from '@/lib/providers/pause';
import { profileNotFound, withNoStore } from '@/lib/providers/responses';
import { pauseSchema } from '@/lib/validation/pause';

// Provider routes: "Disponible / En pause" of the logged-in provider. Always the caller's own profile,
// found from the logged-in user, never from an id. Every answer is 200 { pause: { paused, until } }.
// See docs/api-contract.md, "Provider pause".

// The pause as it is now (a pause whose end date has passed is "not paused").
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const pause = await getMyPause(auth.user.id, new Date());
  return pause === null ? profileNotFound() : authJson({ pause }, 200);
}

// Pauses the provider. Body { until?: ISO date | null }: the end of the pause, in the future and at
// most 365 days away; left out or null = "until I come back".
//  - 400 VALIDATION_ERROR: `until` is not a date, is in the past or too far, or the body is not a JSON object.
export async function PUT(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const now = new Date();
  const parsed = pauseSchema(now).safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const pause = await startMyPause(auth.user.id, parsed.data.until ?? null, now);
  return pause === null ? profileNotFound() : authJson({ pause }, 200);
}

// The provider is available again ("Disponible"). Safe to call when not paused.
export async function DELETE(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const pause = await endMyPause(auth.user.id);
  return pause === null ? profileNotFound() : authJson({ pause }, 200);
}
