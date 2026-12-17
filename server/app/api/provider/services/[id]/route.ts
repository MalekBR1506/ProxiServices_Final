import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { serviceNotFound, unknownCategory, withNoStore } from '@/lib/providers/responses';
import { deleteService, updateService } from '@/lib/providers/service';
import { serviceIdSchema, serviceSchema } from '@/lib/validation/provider';

// Provider routes: change or delete ONE service of the logged-in provider. A service that belongs to
// another provider answers 404 NOT_FOUND, exactly like one that does not exist.
// See docs/api-contract.md, "Provider services".

// Provider route: updates a service. The body is the same as for the creation (all of it is replaced:
// the prices and the duration that are not sent become empty). Answers 200 { service }.
//  - 400 VALIDATION_ERROR: a field breaks a rule, the body is not a JSON object, or the category does
//    not exist (`fields.categoryId`).
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const id = serviceIdSchema.safeParse((await context.params).id);
  if (!id.success) return serviceNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = serviceSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await updateService(user.id, id.data, parsed.data);
  switch (result.kind) {
    case 'updated':
      return authJson({ service: result.service }, 200);
    case 'not-found':
      return serviceNotFound();
    case 'unknown-category':
      return unknownCategory(result.id);
  }
}

// Provider route: deletes a service. Answers 200 { service } (the service that was deleted). The
// bookings that used the service are kept (their link to the service is emptied).
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const id = serviceIdSchema.safeParse((await context.params).id);
  if (!id.success) return serviceNotFound();

  const result = await deleteService(user.id, id.data);
  if (result.kind === 'not-found') return serviceNotFound();

  return authJson({ service: result.service }, 200);
}
