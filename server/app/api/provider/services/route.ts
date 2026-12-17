import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { profileNotFound, unknownCategory, withNoStore } from '@/lib/providers/responses';
import { createService, listServices } from '@/lib/providers/service';
import { serviceSchema } from '@/lib/validation/provider';

// Provider route: the services of the logged-in provider. Answers 200 { services }, sorted by title.
// The services are always the caller's own: the provider is found from the logged-in user.
// See docs/api-contract.md, "Provider services".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const result = await listServices(user.id);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ services: result.services }, 200);
}

// Provider route: creates a service for the logged-in provider. The provider is never taken from the
// body (a `providerId` that is sent is ignored). Answers 201 { service }.
//  - 400 VALIDATION_ERROR: a field breaks a rule, the body is not a JSON object, or the category does
//    not exist (`fields.categoryId`).
export async function POST(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = serviceSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createService(user.id, parsed.data);
  switch (result.kind) {
    case 'created':
      return authJson({ service: result.service }, 201);
    case 'not-found':
      return profileNotFound();
    case 'unknown-category':
      return unknownCategory(result.id);
  }
}
