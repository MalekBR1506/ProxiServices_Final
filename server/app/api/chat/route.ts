import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/admin/responses';
import { LlmError, callModel } from '@/lib/chatbot/llm';
import { maskPersonalData } from '@/lib/chatbot/privacy';
import { buildContents } from '@/lib/chatbot/prompt';
import { assistantUnavailable } from '@/lib/chatbot/responses';
import { chatRequestSchema } from '@/lib/validation/chat';

// The chatbot: a message of a logged in user, answered by the model. Body { message, conversationId?,
// lat?, lng? }. Answers 200 { reply, category, urgency, action, language }, 400, 401 or 503. See
// docs/api-contract.md, "Chat".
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

  // TODO(M9 step 3, "save conversations and messages"): `conversationId` is accepted but ignored for
  // now. Step 3 loads the last messages of that conversation (the history), saves the new ones and
  // sends the id back. Until then every message is a new conversation with no history.
  // TODO(M9 step 4): `lat` and `lng` are for the search of providers near the client.
  const { message } = parsed.data;

  // Phone numbers and e-mails are removed BEFORE the text goes to the model (and, in step 3, before
  // it is stored).
  const contents = buildContents([], maskPersonalData(message));

  try {
    const { reply, category, urgency, action, language } = await callModel(contents);
    return authJson({ reply, category, urgency, action, language }, 200);
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    // What went wrong, and nothing else: never the message of the client, the key or the model.
    console.error('chat: the model call failed', { kind: error.kind, status: error.status });
    return assistantUnavailable();
  }
}
