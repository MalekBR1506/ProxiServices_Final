import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { createTimeOff, listTimeOffs } from '@/lib/providers/availability';
import { profileNotFound, withNoStore } from '@/lib/providers/responses';
import { timeOffSchema } from '@/lib/validation/availability';

// Provider route: the time off of the logged-in provider. Answers 200 { timeOffs }, the first to start
// first. See docs/api-contract.md, "Provider time off".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const result = await listTimeOffs(auth.user.id);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ timeOffs: result.timeOffs }, 200);
}

// Provider route: adds a time off. Answers 201 { timeOff }.
//  - 400 VALIDATION_ERROR: `from` or `to` is not an ISO 8601 date and time, `from` is not before `to`,
//    the reason is too long, or the body is not a JSON object.
export async function POST(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = timeOffSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createTimeOff(auth.user.id, parsed.data);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ timeOff: result.timeOff }, 201);
}
