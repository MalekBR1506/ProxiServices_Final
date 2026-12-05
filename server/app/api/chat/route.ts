import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/admin/responses';
import {
  addMessage,
  loadHistory,
  ownsConversation,
  startConversation,
} from '@/lib/chatbot/conversations';
import { LlmError, callModel } from '@/lib/chatbot/llm';
import { maskPersonalData } from '@/lib/chatbot/privacy';
import { buildContents, type ChatHistoryMessage } from '@/lib/chatbot/prompt';
import { assistantUnavailable, conversationNotFound } from '@/lib/chatbot/responses';
import { chatRequestSchema } from '@/lib/validation/chat';

// The chatbot: a message of a logged in user, answered by the model. Body { message, conversationId?,
// lat?, lng? }. Without conversationId a new conversation starts; with one, the message continues it
// (the model reads the last messages of it). Answers 200 { conversationId, reply, category, urgency,
// action, language }, 400, 401, 404 or 503. See docs/api-contract.md, "Chat".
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

  // TODO(M9 step 4): `lat` and `lng` are for the search of providers near the client.
  const { message, conversationId: requestedId } = parsed.data;

  // Phone numbers and e-mails are removed BEFORE the text is stored and before it goes to the model:
  // the original text is not kept anywhere.
  const text = maskPersonalData(message);

  // The conversation, and what the model has already read of it. The history is read BEFORE the new
  // message is saved, so the new message is not in it twice.
  let conversationId: string;
  let history: ChatHistoryMessage[] = [];
  if (requestedId === undefined) {
    conversationId = await startConversation(auth.user.id, text);
  } else {
    if (!(await ownsConversation(auth.user.id, requestedId))) return conversationNotFound();
    conversationId = requestedId;
    history = await loadHistory(conversationId);
    await addMessage(conversationId, 'USER', text);
  }

  // The message of the client is saved even when the model fails: only the answer is missing.
  try {
    const { reply, category, urgency, action, language } = await callModel(
      buildContents(history, text),
    );
    await addMessage(conversationId, 'ASSISTANT', reply);
    return authJson({ conversationId, reply, category, urgency, action, language }, 200);
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    // What went wrong, and nothing else: never the message of the client, the key or the model.
    console.error('chat: the model call failed', { kind: error.kind, status: error.status });
    return assistantUnavailable();
  }
}
