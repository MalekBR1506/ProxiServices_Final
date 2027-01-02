import { validationError } from '@/lib/api-error';
import { tradeRequestDecided, tradeRequestNotFound, withNoStore } from '@/lib/admin/responses';
import { decideTradeRequest } from '@/lib/admin/trade-requests';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { clearTradesCache } from '@/lib/chatbot/trades';
import { providerIdSchema, tradeRequestDecisionSchema } from '@/lib/validation/admin';

// Admin route: accept or refuse a PENDING trade request. Body
//   { "status": "ACCEPTED", "category": { slug, nameFr, nameAr, nameEn, icon } } or
//   { "status": "REFUSED", "reason": "..." }.
// Answers 200 { tradeRequest, category, categoryCreated }, 404, 409 INVALID_TRANSITION, 400 or 500 (the
// decision, the trade and the row of the admin log are one transaction: if one fails, nothing changed).
// See docs/api-contract.md, "Admin trade requests".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = providerIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return tradeRequestNotFound();
  }

  const read = await readJsonObject(request);
  if (!read.ok) {
    return withNoStore(read.response);
  }
  const parsed = tradeRequestDecisionSchema.safeParse(read.body);
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  let result;
  try {
    result = await decideTradeRequest(id.data, parsed.data, auth.user.id);
  } catch (error) {
    // The transaction was rolled back: nothing changed. Nothing of the error goes out.
    console.error('admin: the trade request decision failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return authJson({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }, 500);
  }
  // A trade may have been created: the chatbot must know it at once.
  if (result.kind === 'ok' && result.created) clearTradesCache();
  switch (result.kind) {
    case 'ok':
      return authJson(
        {
          tradeRequest: result.tradeRequest,
          category: result.category,
          categoryCreated: result.created,
        },
        200,
      );
    case 'not_found':
      return tradeRequestNotFound();
    case 'conflict':
      return tradeRequestDecided(result.status);
  }
}
