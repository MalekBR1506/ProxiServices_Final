import { api, ApiError } from '@/lib/api';
import { DEFAULT_ERROR_MESSAGE, errorMessage } from '@/lib/error-messages';

import { deleteStrings } from './strings';

// DELETE /api/account { password } (docs/api-contract.md, "Delete my account"): the logic of the
// "Supprimer mon compte" screen, without React, so it is tested in __tests__/delete-account.test.ts.

export type DeleteFailure = Readonly<{
  // Under the password field (a wrong password).
  passwordError?: string;
  // Above the button (no network, an admin, anything else).
  general?: string;
}>;

export type DeleteResult = { ok: true } | { ok: false; failure: DeleteFailure };

// Chooses our own French text from the error code. The message of the API is English and for
// developers, so it is never shown.
export function describeDeleteFailure(error: unknown): DeleteFailure {
  if (!(error instanceof ApiError)) return { general: DEFAULT_ERROR_MESSAGE };
  switch (error.code) {
    case 'VALIDATION_ERROR':
      // fields.password: the password is wrong (or missing). Anything else is a general problem.
      return error.fields && 'password' in error.fields
        ? { passwordError: deleteStrings.passwordWrong }
        : { general: DEFAULT_ERROR_MESSAGE };
    case 'FORBIDDEN':
      return { general: deleteStrings.forbidden };
    default:
      // NETWORK_ERROR and NO_API_URL: "Impossible de joindre le serveur"; the rest: the generic text.
      return { general: errorMessage(error.code) };
  }
}

// Deletes the account of the logged-in user. On success the toast is shown and signOut() deletes the
// token from the phone: the root layout then opens the login. A failure changes nothing and is
// returned to the screen. (A 401 UNAUTHENTICATED is already handled by the API client: it signs out.)
export async function deleteMyAccount(
  password: string,
  actions: Readonly<{ signOut: () => Promise<void>; showToast: (message: string) => void }>,
): Promise<DeleteResult> {
  try {
    await api('/api/account', { method: 'DELETE', body: { password } });
  } catch (error) {
    return { ok: false, failure: describeDeleteFailure(error) };
  }
  actions.showToast(deleteStrings.done);
  await actions.signOut();
  return { ok: true };
}
