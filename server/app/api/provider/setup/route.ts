import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { getSetup, updateSetup } from '@/lib/provider-setup/service';
import { profileNotFound, withNoStore } from '@/lib/providers/responses';
import { setupUpdateSchema } from '@/lib/validation/provider-setup';

// Provider route: the progress of the set-up wizard of the logged-in provider. Answers 200 { setup }.
// See docs/api-contract.md, "Provider set-up".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const setup = await getSetup(auth.user.id);
  if (setup === null) return profileNotFound();
  return authJson({ setup }, 200);
}

// Provider route: a PARTIAL update of the progress. Answers 200 { setup }.
//  - 400 VALIDATION_ERROR: unknown field or value, nothing sent, or a required step set to SKIPPED.
export async function PATCH(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = setupUpdateSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const setup = await updateSetup(auth.user.id, parsed.data);
  if (setup === null) return profileNotFound();
  return authJson({ setup }, 200);
}
