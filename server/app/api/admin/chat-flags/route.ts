import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { listChatFlags } from '@/lib/chat-flags/flags';
import { withNoStore } from '@/lib/chat-flags/responses';
import { adminChatFlagsQuerySchema } from '@/lib/validation/chat-flag';

// Admin route: the flags of the answers of the chatbot, newest first, with filters on the reason and the
// status. Answers 200 { items, page, limit, total, counts }. See docs/api-contract.md, "Chat flags".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const parsed = adminChatFlagsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  return authJson(await listChatFlags(parsed.data), 200);
}
