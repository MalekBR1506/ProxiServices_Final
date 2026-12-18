import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { listFavourites } from '@/lib/favourites/service';
import { favouritesQuerySchema } from '@/lib/validation/favourite';

// Client route: the favourites of the logged-in client, newest first, each as an item of the search
// (`GET /api/providers`). Only the providers that are listed appear. Answers 200
// { items, page, limit, total }, 400 for a bad page or limit, 401, or 403 for a provider or an admin.
// See docs/api-contract.md, "Favourites".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const parsed = favouritesQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    const response = validationError(parsed.error);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }

  return authJson(await listFavourites(user.id, parsed.data), 200);
}
