import { api, ApiError } from '@/lib/api';
import { isUser } from '@/lib/session';

import type { AuthAnswer } from './requests';
import { authErrors, authRequestErrors, passwordFieldStrings, resetStrings } from './strings';

// Forgot password (docs/api-contract.md, "Forgot password", "Check reset code" and "Reset password"):
// the email gets a 6-digit code, the code is checked, then it is sent with the new password.

// The app waits this long before it offers "Renvoyer le code" (the server also limits it: 5 requests
// in 15 minutes).
export const RESET_RESEND_SECONDS = 60;

export type ResetStep = 'email' | 'code' | 'password';

// What is wrong with the second typing of the new password, or undefined.
export function confirmError(password: string, confirmation: string): string | undefined {
  return password === confirmation ? undefined : passwordFieldStrings.mismatch;
}

// The message under the "confirm the password" field. It only shows once the person has LEFT the field
// (`left`), or tried to send the form, and not on every letter; after that it follows what is typed, so it
// goes away as soon as the two passwords are the same. Nothing is shown for a field that is not left yet.
export function shownConfirmError(
  password: string,
  confirmation: string,
  left: boolean,
): string | undefined {
  return left ? confirmError(password, confirmation) : undefined;
}

// The form can be sent only when the two typings of the password are the same (an empty second
// typing is not the same as a password that was typed).
export function passwordsMatch(password: string, confirmation: string): boolean {
  return confirmError(password, confirmation) === undefined;
}

// The step a "back" goes to, or null to leave the screen.
export function previousStep(step: ResetStep): ResetStep | null {
  if (step === 'password') return 'code';
  return step === 'code' ? 'email' : null;
}

// Seconds left before the deadline, never below 0. Counted from the clock and not from the ticks:
// timers stop while the user is away reading the email.
export function secondsUntil(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export async function forgotPasswordRequest(email: string): Promise<void> {
  // French until the app has its languages (R9).
  await api.post('/api/auth/forgot-password', { email: email.trim(), language: 'fr' });
}

// Throws INVALID_CODE for a wrong or expired code. The code stays usable for the reset.
export async function checkResetCodeRequest(email: string, code: string): Promise<void> {
  await api.post('/api/auth/check-reset-code', { email: email.trim(), code });
}

export async function resetPasswordRequest(
  email: string,
  code: string,
  newPassword: string,
): Promise<AuthAnswer> {
  const answer = await api.post<{ token?: unknown; user?: unknown }>('/api/auth/reset-password', {
    email: email.trim(),
    code,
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

// What to show after a failed request, and on which step. `field` means under the field of that step;
// otherwise the message goes above the button. Without `step` the user stays where they are.
export type ResetFailure = Readonly<{ step?: ResetStep; message: string; field: boolean }>;

export function describeResetFailure(error: unknown): ResetFailure {
  const general = (message: string): ResetFailure => ({ message, field: false });
  if (!(error instanceof ApiError)) return general(authRequestErrors.generic);

  switch (error.code) {
    case 'INVALID_CODE':
      return { step: 'code', message: resetStrings.invalidCode, field: true };
    case 'RATE_LIMITED':
      return general(resetStrings.tooMany);
    case 'VALIDATION_ERROR':
      if (error.fields && 'email' in error.fields) {
        return { step: 'email', message: authErrors.email.invalid, field: true };
      }
      if (error.fields && 'newPassword' in error.fields) {
        // The screen checked the rules already: the server refuses the current password.
        return { step: 'password', message: passwordFieldStrings.same, field: true };
      }
      return general(authRequestErrors.generic);
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return general(authRequestErrors.network);
    default:
      return general(authRequestErrors.generic);
  }
}
