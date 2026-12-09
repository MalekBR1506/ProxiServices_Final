import { validationError } from '@/lib/api-error';
import { changeProviderStatus } from '@/lib/admin/providers';
import {
  emailNotVerified,
  invalidTransition,
  providerNotFound,
  withNoStore,
} from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { providerActionSchema, providerIdSchema } from '@/lib/validation/admin';

// Admin route: approve or suspend a provider. Body { "action": "approve" | "suspend" }; `id` is the id
// of the provider profile. Answers 200 { provider }, 404, 409 INVALID_TRANSITION, 409 EMAIL_NOT_VERIFIED
// (approving a provider whose email is not verified), 400 or 500 (the change
// and its row of the admin log are one transaction: if one fails, nothing changed). See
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

  let result;
  try {
    result = await changeProviderStatus(id.data, parsed.data.action, auth.user.id);
  } catch (error) {
    // The transaction was rolled back: the status did not change. Nothing of the error goes out.
    console.error('admin: the provider change failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return authJson({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }, 500);
  }
  switch (result.kind) {
    case 'ok':
      return authJson({ provider: result.provider }, 200);
    case 'not_found':
      return providerNotFound();
    case 'conflict':
      return invalidTransition(parsed.data.action, result.status);
    case 'email_not_verified':
      return emailNotVerified();
  }
}
