import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import {
  profileNotFound,
  existingTrade,
  tooManyTradeRequests,
  tradeRequestExists,
  withNoStore,
} from '@/lib/providers/responses';
import {
  createTradeRequest,
  listTradeRequests,
  MAX_PENDING_TRADE_REQUESTS,
} from '@/lib/providers/trade-request';
import { tradeRequestSchema } from '@/lib/validation/trade-request';

// Provider route: the trade requests of the logged-in provider, the newest first. Answers
// 200 { tradeRequests }. See docs/api-contract.md, "Provider trade requests".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const result = await listTradeRequests(auth.user.id);
  if (result.kind === 'not-found') return profileNotFound();

  return authJson({ tradeRequests: result.tradeRequests }, 200);
}

// Provider route: asks for a trade that is not in the list. The provider is never taken from the body.
// Answers 201 { tradeRequest } with the status PENDING.
//  - 400 VALIDATION_ERROR: `text` is missing or is not 3 to 60 characters, or the body is not a JSON object.
//  - 409 TRADE_ALREADY_LISTED: `text` is already the name of a trade of the list.
//  - 409 TRADE_REQUEST_EXISTS: the provider already has a PENDING request with the same text.
//  - 409 TOO_MANY_TRADE_REQUESTS: the provider already has 5 PENDING requests.
export async function POST(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = tradeRequestSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createTradeRequest(auth.user.id, parsed.data);
  switch (result.kind) {
    case 'created':
      return authJson({ tradeRequest: result.tradeRequest }, 201);
    case 'not-found':
      return profileNotFound();
    case 'existing-trade':
      return existingTrade();
    case 'duplicate':
      return tradeRequestExists();
    case 'too-many':
      return tooManyTradeRequests(MAX_PENDING_TRADE_REQUESTS);
  }
}
