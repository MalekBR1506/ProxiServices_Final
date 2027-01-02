import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { rateLimit, rateLimited } from '@/lib/rate-limit';
import { createChatFlag } from '@/lib/chat-flags/flags';
import { CHAT_FLAG_LIMIT } from '@/lib/chat-flags/limit';
import { alreadyFlagged, answerNotFound, withNoStore } from '@/lib/chat-flags/responses';
import { createChatFlagSchema } from '@/lib/validation/chat-flag';

// A logged-in user flags one answer of the chatbot. Body { messageId | answer, reason, comment? }: the
// answer is given by its id or by its text (one of the two). Answers 201 { flag }, 400, 401, 404 (the
// answer is not in a conversation of the caller) or 409 ALREADY_FLAGGED. See docs/api-contract.md,
// "Chat flags".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const limited = rateLimit(`chat-flag:${auth.user.id}`, CHAT_FLAG_LIMIT);
  if (!limited.allowed) return rateLimited(limited.retryAfter);

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = createChatFlagSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createChatFlag(auth.user.id, parsed.data);
  switch (result.kind) {
    case 'ok':
      return authJson({ flag: result.flag }, 201);
    case 'answer_not_found':
      return answerNotFound();
    case 'already_flagged':
      return alreadyFlagged();
  }
}
