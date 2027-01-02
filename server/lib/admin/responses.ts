import type { ProviderStatus, TradeRequestStatus } from '@/app/generated/prisma/client';
import { authJson } from '@/lib/auth/responses';

import type { ProviderAction } from '@/lib/validation/admin';

// Error answers of the admin routes, in the contract shape { error: { code, message } } and never
// cached (like every answer of the admin routes).

// The 400 answers come from the shared helpers (lib/api-error.ts, lib/auth/request.ts), which do not
// say how to cache them. Every answer of an admin route is `no-store`, so the admin routes add it.
export function withNoStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

// 404: the provider does not exist.
export function providerNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Provider not found.' } }, 404);
}

// 409: the provider is in a status that does not allow the action (approving an APPROVED provider...).
export function invalidTransition(action: ProviderAction, status: ProviderStatus): Response {
  return authJson(
    {
      error: {
        code: 'INVALID_TRANSITION',
        message: `Cannot ${action} a provider that is ${status}.`,
      },
    },
    409,
  );
}

// 404: the trade request does not exist.
export function tradeRequestNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Trade request not found.' } }, 404);
}

// 409: the trade request was already decided (two admins, or a second click).
export function tradeRequestDecided(status: TradeRequestStatus): Response {
  return authJson(
    {
      error: {
        code: 'INVALID_TRANSITION',
        message: `Cannot decide a trade request that is ${status}.`,
      },
    },
    409,
  );
}
