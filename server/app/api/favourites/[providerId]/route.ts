import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { addFavourite, removeFavourite } from '@/lib/favourites/service';
import { providerIdSchema } from '@/lib/validation/admin';

type Context = { params: Promise<{ providerId: string }> };

// Client route: saves a provider (the id of the provider PROFILE) as a favourite. Safe to repeat: saving
// a provider that is already a favourite is still a 200. Answers 200 { providerId, favourite: true },
// 404 NOT_FOUND when the provider does not exist or is not listed (the same answer as
// `GET /api/providers/{id}`), 401, or 403 for a provider or an admin.
// See docs/api-contract.md, "Favourites".
export async function PUT(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  // An id that is empty or too long can not exist.
  const id = providerIdSchema.safeParse((await context.params).providerId);
  const result = id.success ? await addFavourite(user.id, id.data) : { kind: 'not-found' as const };
  if (result.kind === 'not-found') {
    return authJson({ error: { code: 'NOT_FOUND', message: 'Provider not found.' } }, 404);
  }

  return authJson({ providerId: id.data, favourite: true }, 200);
}

// Client route: removes a favourite. Safe to repeat: removing one that is not a favourite (or whose
// provider does not exist any more) is still a 200. Answers 200 { providerId, favourite: false }, 401, or
// 403 for a provider or an admin.
export async function DELETE(request: Request, context: Context) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const { providerId } = await context.params;
  const id = providerIdSchema.safeParse(providerId);
  // An id that can not exist is not a favourite: nothing to remove.
  if (id.success) await removeFavourite(user.id, id.data);

  return authJson({ providerId, favourite: false }, 200);
}
