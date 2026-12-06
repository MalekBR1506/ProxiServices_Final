import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/admin/responses';
import {
  addMessage,
  flagMessage,
  loadHistory,
  ownsConversation,
  startConversation,
} from '@/lib/chatbot/conversations';
import { askAssistant } from '@/lib/chatbot/assistant';
import { maskPersonalData } from '@/lib/chatbot/privacy';
import { buildContents, type ChatHistoryMessage } from '@/lib/chatbot/prompt';
import { conversationNotFound } from '@/lib/chatbot/responses';
import { rateLimit, rateLimited } from '@/lib/rate-limit';
import { chatRequestSchema } from '@/lib/validation/chat';

// 20 messages per 10 minutes for each user (docs/chatbot.md, "Privacy and limits").
const CHAT_RATE_LIMIT = { limit: 20, windowMs: 10 * 60 * 1000 };

// The chatbot: a message of a logged in user, answered by the model. Body { message, conversationId?,
// lat?, lng? }. Without conversationId a new conversation starts; with one, the message continues it
// (the model reads the last messages of it). Answers 200 { conversationId, reply, category, urgency,
// action, language }, 400, 401, 404 or 429 (more than 20 messages in 10 minutes). See docs/api-contract.md, "Chat".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) {
    return withNoStore(read.response);
  }
  const parsed = chatRequestSchema.safeParse(read.body);
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  // The rate limit comes BEFORE anything is saved and before any model is called: a refused message
  // costs nothing. A message that is not valid (400) does not count.
  const limited = rateLimit(`chat:${auth.user.id}`, CHAT_RATE_LIMIT);
  if (!limited.allowed) return rateLimited(limited.retryAfter);

  // TODO(M9 step 4): `lat` and `lng` are for the search of providers near the client.
  const { message, conversationId: requestedId } = parsed.data;

  // Phone numbers and e-mails are removed BEFORE the text is stored and before it goes to the model:
  // the original text is not kept anywhere.
  const text = maskPersonalData(message);

  // The conversation, and what the model has already read of it. The history is read BEFORE the new
  // message is saved, so the new message is not in it twice.
  let conversationId: string;
  let messageId: string;
  let history: ChatHistoryMessage[] = [];
  if (requestedId === undefined) {
    ({ conversationId, messageId } = await startConversation(auth.user.id, text));
  } else {
    if (!(await ownsConversation(auth.user.id, requestedId))) return conversationNotFound();
    conversationId = requestedId;
    history = await loadHistory(conversationId);
    messageId = await addMessage(conversationId, 'USER', text);
  }

  // The message of the client is saved before anybody answers, so it is kept whatever happens next.
  // Gemini, then Groq, then the keyword fallback (lib/chatbot/assistant.ts, which also logs which one
  // answered or failed): there is always an answer, so this route never answers 503.
  const { reply, category, urgency, action, language, safety } = await askAssistant(
    buildContents(history, text),
    text,
  );
  await addMessage(conversationId, 'ASSISTANT', reply);
  // A model judged the message of the client: anything but ok is flagged for the admin. The keyword
  // fallback judges nothing (its safety is always ok), so it never flags. The app does not get `safety`:
  // it is for the server and the admin, not for the screen of the client.
  if (safety !== 'ok') await flagMessage(messageId, safety);
  return authJson({ conversationId, reply, category, urgency, action, language }, 200);
}
