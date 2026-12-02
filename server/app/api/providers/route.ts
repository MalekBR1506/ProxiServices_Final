import { validationError, validationErrorResponse } from '@/lib/api-error';
import { checkQueryCombination, providersQuerySchema } from '@/lib/search/params';
import { searchProviders } from '@/lib/search/query';

// Public route: search providers. Step 2 applies the category and delegation filters.
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = providersQuerySchema.safeParse(params);
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const conflicts = checkQueryCombination(parsed.data);
  if (conflicts) {
    return validationErrorResponse(conflicts);
  }

  return Response.json(await searchProviders(parsed.data));
}
