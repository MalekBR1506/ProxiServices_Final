import { providerIdSchema } from '@/lib/validation/admin';
import { getListedProvider } from '@/lib/search/provider';

// Public route (no login): the page of one provider, with its categories, services and rating.
// Answers 200 with the provider, or 404 NOT_FOUND when the id does not exist or the provider is not
// listed (not APPROVED, or without a service), the same answer for both. See docs/api-contract.md,
// "Public provider".
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  // An id that is empty or too long can not exist.
  const id = providerIdSchema.safeParse((await context.params).id);
  const provider = id.success ? await getListedProvider(id.data) : null;
  if (provider === null) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Provider not found.' } },
      { status: 404 },
    );
  }

  return Response.json(provider);
}
