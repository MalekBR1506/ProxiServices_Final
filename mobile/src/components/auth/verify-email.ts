import { api, ApiError } from '@/lib/api';
import { isUser, type User } from '@/lib/session';

import { authRequestErrors, verifyStrings } from './strings';

// Email verification (docs/api-contract.md, "Verify email" and "Resend the code"): at registration a
// code of 6 digits is sent to the email; the user types it in the banner of the Profil / Compte tab.

export const CODE_LENGTH = 6;
// The app waits this long before it offers "Renvoyer le code" again (the server also limits it:
// 5 requests in 15 minutes).
export const RESEND_COOLDOWN_SECONDS = 30;

// Keeps the digits of what was typed or pasted, at most 6. Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩ and
// ۰۱۲۳۴۵۶۷۸۹), which an Arabic keyboard can type, become 0-9. A code with spaces ("482 913") works.
export function sanitizeCode(text: string): string {
  return text
    .replaceAll(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replaceAll(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replaceAll(/\D/g, '')
    .slice(0, CODE_LENGTH);
}

export function isCodeComplete(code: string): boolean {
  return code.length === CODE_LENGTH;
}

// POST /api/auth/verify-email: answers the user with emailVerified true, which replaces the one the
// phone keeps.
export async function verifyEmailRequest(code: string): Promise<User> {
  const answer = await api.post<{ user?: unknown }>('/api/auth/verify-email', { code });
  if (!isUser(answer.user)) {
    throw new ApiError({
      status: 200,
      code: 'INVALID_RESPONSE',
      message: 'Unexpected answer of the server',
    });
  }
  return answer.user;
}

// POST /api/auth/resend-code: a new code is sent, the old one is cancelled. The email is in French
// until the app has its languages (R9).
export async function resendCodeRequest(): Promise<void> {
  await api.post('/api/auth/resend-code', { language: 'fr' });
}

// The text to show after a failed request, chosen from the error code (never from the English message of
// the API). A wrong or expired code is the same answer for both, so the text covers both.
export function describeVerifyFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return authRequestErrors.generic;

  switch (error.code) {
    case 'INVALID_CODE':
      return verifyStrings.invalidCode;
    case 'RATE_LIMITED':
      return verifyStrings.tooMany;
    case 'VALIDATION_ERROR':
      return verifyStrings.incomplete;
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return authRequestErrors.network;
    default:
      return authRequestErrors.generic;
  }
}
