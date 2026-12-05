import { validationError } from '@/lib/api-error';
import { changeProviderStatus } from '@/lib/admin/providers';
import { invalidTransition, providerNotFound, withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { providerActionSchema, providerIdSchema } from '@/lib/validation/admin';

// Admin route: approve or suspend a provider. Body { "action": "approve" | "suspend" }; `id` is the id
// of the provider profile. Answers 200 { provider }, 404, 409 INVALID_TRANSITION or 400. See
// docs/api-contract.md, "Admin".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = providerIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return providerNotFound();
  }

  const read = await readJsonObject(request);
  if (!read.ok) {
    return withNoStore(read.response);
  }
  const parsed = providerActionSchema.safeParse(read.body);
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  const result = await changeProviderStatus(id.data, parsed.data.action);
  switch (result.kind) {
    case 'ok':
      return authJson({ provider: result.provider }, 200);
    case 'not_found':
      return providerNotFound();
    case 'conflict':
      return invalidTransition(parsed.data.action, result.status);
  }
}
