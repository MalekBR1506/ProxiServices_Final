import { validationError, validationErrorResponse } from '@/lib/api-error';
import { deleteAccount } from '@/lib/account/delete';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson, unauthenticated } from '@/lib/auth/responses';
import { deleteFile } from '@/lib/storage';
import { deleteAccountSchema } from '@/lib/validation/account';

// Private route: the logged-in user deletes their own account (docs/api-contract.md, "Delete my
// account"). Body { password }. Answers 200 { deleted: true }, 400 VALIDATION_ERROR (a missing body or
// password, or a wrong one: fields.password), 401 UNAUTHENTICATED, or 403 FORBIDDEN for an ADMIN (an
// admin can not delete themselves this way).
export async function DELETE(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) {
    return auth;
  }

  const read = await readJsonObject(request);
  if (!read.ok) {
    return read.response;
  }
  const parsed = deleteAccountSchema.safeParse(read.body);
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const result = await deleteAccount(auth.user, parsed.data.password);
  switch (result.kind) {
    case 'wrong-password':
      return validationErrorResponse({ password: 'Wrong password' });
    case 'gone':
      // Deleted by another request a moment ago: the user is not logged in any more.
      return unauthenticated();
    case 'deleted':
      // The profile photo goes too, once the account is erased.
      await deleteFile(result.avatarUrl);
      await Promise.all(result.voiceUrls.map((url) => deleteFile(url)));
      return authJson({ deleted: true }, 200);
  }
}
