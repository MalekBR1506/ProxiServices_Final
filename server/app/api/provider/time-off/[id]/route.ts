import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { deleteTimeOff } from '@/lib/providers/availability';
import { timeOffNotFound } from '@/lib/providers/responses';
import { timeOffIdSchema } from '@/lib/validation/availability';

// Provider route: deletes ONE time off of the logged-in provider. Answers 200 { timeOff } (the one that
// was deleted). A time off that belongs to another provider answers 404 NOT_FOUND, exactly like one
// that does not exist. See docs/api-contract.md, "Provider time off".
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const id = timeOffIdSchema.safeParse((await context.params).id);
  if (!id.success) return timeOffNotFound();

  const result = await deleteTimeOff(auth.user.id, id.data);
  if (result.kind === 'not-found') return timeOffNotFound();

  return authJson({ timeOff: result.timeOff }, 200);
}
