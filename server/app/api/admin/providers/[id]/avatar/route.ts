import { removeProviderAvatar } from '@/lib/admin/avatar';
import { providerNotFound } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { providerIdSchema } from '@/lib/validation/admin';

// Admin route: remove the profile photo of a provider (`id` is the id of the provider profile).
// Answers 200 { avatarUrl: null } (also when there was no photo), 401, 403 FORBIDDEN for a client or a
// provider, or 404 NOT_FOUND. See docs/api-contract.md, "Remove a provider's photo".
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = providerIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return providerNotFound();
  }

  const found = await removeProviderAvatar(id.data);
  return found ? authJson({ avatarUrl: null }, 200) : providerNotFound();
}
