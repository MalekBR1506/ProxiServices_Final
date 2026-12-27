import { validationError } from '@/lib/api-error';
import { authJson } from '@/lib/auth/responses';
import { providerNotFound } from '@/lib/booking/responses';
import { listProviderReviews } from '@/lib/review/list';
import { bookingIdSchema } from '@/lib/validation/booking';
import { listReviewsQuerySchema } from '@/lib/validation/review';

// Public route (no login): the reviews of one provider, newest first unless `sort` asks for the best or
// the worst rating first, with the rating of the provider.
// `{id}` is the provider profile id. Answers 200 { items, page, limit, total, ratingAvg, ratingCount }.
//  - 400 VALIDATION_ERROR: page, limit or sort is not valid.
//  - 404: the provider does not exist, or is not APPROVED (the same answer for both).
// See docs/api-contract.md, "List a provider's reviews".
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  // An id that is empty or too long can not exist.
  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return providerNotFound();

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = listReviewsQuerySchema.safeParse(params);
  if (!query.success) return validationError(query.error);

  const page = await listProviderReviews(id.data, query.data);
  if (!page) return providerNotFound();

  return authJson(page, 200);
}
