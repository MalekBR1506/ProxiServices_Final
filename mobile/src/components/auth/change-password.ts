import { api, ApiError } from '@/lib/api';
import { isUser } from '@/lib/session';

import type { AuthAnswer } from './requests';
import { authRequestErrors, changeStrings, passwordFieldStrings } from './strings';

// POST /api/auth/change-password (docs/api-contract.md, "Change password"): answers a new token, which
// replaces the one of this phone. The other sessions are over.
export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<AuthAnswer> {
  const answer = await api.post<{ token?: unknown; user?: unknown }>('/api/auth/change-password', {
    currentPassword,
    newPassword,
  });
  if (typeof answer.token !== 'string' || !isUser(answer.user)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return { token: answer.token, user: answer.user };
}

// What to show after a failed request: under a field, or above the button (general).
export type ChangeFailure = Readonly<{
  currentPassword?: string;
  newPassword?: string;
  general?: string;
}>;

export function describeChangeFailure(error: unknown): ChangeFailure {
  if (!(error instanceof ApiError)) return { general: authRequestErrors.generic };

  switch (error.code) {
    case 'VALIDATION_ERROR':
      // The screen checked the rules already: a refused current password is a wrong one.
      if (error.fields && 'currentPassword' in error.fields) {
        return { currentPassword: changeStrings.wrongPassword };
      }
      if (error.fields && 'newPassword' in error.fields) {
        return { newPassword: passwordFieldStrings.same };
      }
      return { general: authRequestErrors.generic };
    case 'RATE_LIMITED':
      return { general: changeStrings.tooMany };
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return { general: authRequestErrors.network };
    default:
      return { general: authRequestErrors.generic };
  }
}
