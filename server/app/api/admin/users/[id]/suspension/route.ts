import { validationError } from '@/lib/api-error';
import { liftSuspension } from '@/lib/admin/warnings';
import { notSuspended, userNotFound, warningFailed } from '@/lib/admin/warning-responses';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { liftSuspensionSchema, userIdSchema } from '@/lib/validation/warnings';

// Admin route: lift the suspension of a user (a serious warning, or the 7 days not over yet).
// Optional JSON body { note? }. 200 { lifted: true }, 401, 403, 404, 409 NOT_SUSPENDED. Written in the
// admin log (USER_SUSPENSION_LIFTED).
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = userIdSchema.safeParse((await context.params).id);
  if (!id.success) return withNoStore(userNotFound());

  // The body is optional: an empty one is the same as { }.
  const text = await request.text();
  let body: unknown = {};
  if (text.trim() !== '') {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  const parsed = liftSuspensionSchema.safeParse(body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  let result;
  try {
    result = await liftSuspension(auth.user.id, id.data, parsed.data.note);
  } catch (error) {
    console.error('admin: lifting a suspension failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(warningFailed());
  }
  switch (result.kind) {
    case 'ok':
      return withNoStore(authJson({ lifted: true }, 200));
    case 'not_found':
      return withNoStore(userNotFound());
    case 'not_suspended':
      return withNoStore(notSuspended());
  }
}
