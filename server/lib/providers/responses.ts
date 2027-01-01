import { validationErrorResponse } from '@/lib/api-error';
import { authJson } from '@/lib/auth/responses';

// Answers of the provider routes, in the contract shape { error: { code, message } }. Every answer of
// a provider route is `no-store`: it holds the phone number and the position of the provider.

// The 400 answers come from the shared helpers (lib/api-error.ts, lib/auth/request.ts), which do not
// say how to cache them.
export function withNoStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

// 404: the logged-in provider has no profile (every provider gets one when registering, so this
// only happens for an account that was made by hand).
export function profileNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Provider profile not found.' } }, 404);
}

// 400: one of the category ids does not exist. The ids that are unknown are listed, so the app can tell.
export function unknownCategories(ids: readonly string[]): Response {
  return withNoStore(
    validationErrorResponse({ categoryIds: `Unknown category: ${ids.join(', ')}` }),
  );
}

// 400: the category of a service does not exist (`fields.categoryId`).
export function unknownCategory(id: string): Response {
  return withNoStore(validationErrorResponse({ categoryId: `Unknown category: ${id}` }));
}

// 404: the service does not exist OR belongs to another provider. The answer is the same for both, so
// a provider can not find out which ids exist.
export function serviceNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Service not found.' } }, 404);
}

// 409: the text of a trade request is already the name of a trade of the list. It has its own code, so
// the app can tell the provider to pick it from the list without reading a validation error.
export function existingTrade(): Response {
  return authJson(
    {
      error: {
        code: 'TRADE_ALREADY_LISTED',
        message: 'This trade is already in the list: pick it from the list.',
      },
    },
    409,
  );
}

// 409: the provider already has the most PENDING trade requests allowed (MAX_PENDING_TRADE_REQUESTS).
export function tooManyTradeRequests(max: number): Response {
  return authJson(
    {
      error: {
        code: 'TOO_MANY_TRADE_REQUESTS',
        message: `You already have ${max} pending trade requests: wait for an answer first.`,
      },
    },
    409,
  );
}

// 409: the provider already has a PENDING trade request with this text.
export function tradeRequestExists(): Response {
  return authJson(
    {
      error: {
        code: 'TRADE_REQUEST_EXISTS',
        message: 'You already have a pending request for this trade.',
      },
    },
    409,
  );
}

// 404: the time off does not exist OR belongs to another provider (the same answer for both).
export function timeOffNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Time off not found.' } }, 404);
}
