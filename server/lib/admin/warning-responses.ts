import { authJson } from '@/lib/auth/responses';

// Error answers of the warning routes, in the contract shape { error: { code, message } }. They are
// never cached: the admin routes answer `no-store` (see responses.ts, withNoStore).

export function userNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'User not found.' } }, 404);
}

export function reportNotFoundForWarning(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Report not found.' } }, 404);
}

// 409: the person is not the client or the provider of the booking of the report.
export function notAParty(): Response {
  return authJson(
    {
      error: {
        code: 'USER_NOT_IN_REPORT',
        message: 'This user is neither the client nor the provider of the booking of the report.',
      },
    },
    409,
  );
}

// 409: nothing to lift.
export function notSuspended(): Response {
  return authJson(
    { error: { code: 'NOT_SUSPENDED', message: 'This user is not suspended.' } },
    409,
  );
}

export function warningFailed(): Response {
  return authJson({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }, 500);
}
