import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { reviewChatFlag } from '@/lib/chat-flags/flags';
import {
  flagAlreadyReviewed,
  flagNotFound,
  internalError,
  withNoStore,
} from '@/lib/chat-flags/responses';
import { chatFlagIdSchema, reviewChatFlagSchema } from '@/lib/validation/chat-flag';

// Admin route: mark a flag REVIEWED. Body { "status": "REVIEWED", "adminNote"? }. Answers 200 { flag }, 404,
// 409 INVALID_TRANSITION (already reviewed), 400 or 500 (the change and its row of the admin log are one
// transaction). See docs/api-contract.md, "Chat flags".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = chatFlagIdSchema.safeParse((await context.params).id);
  if (!id.success) return flagNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = reviewChatFlagSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  let result;
  try {
    result = await reviewChatFlag(id.data, parsed.data.adminNote, auth.user.id);
  } catch (error) {
    console.error('admin: the chat flag change failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return internalError();
  }
  switch (result.kind) {
    case 'ok':
      return authJson({ flag: result.flag }, 200);
    case 'not_found':
      return flagNotFound();
    case 'conflict':
      return flagAlreadyReviewed();
  }
}
