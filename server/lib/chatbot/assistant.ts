import { callGroq } from './groq';
import { LlmError, callModel } from './llm';
import type { GeminiContent } from './prompt';
import type { ChatReply } from './types';

// Which model answers the client (docs/chatbot.md, "Method"): Gemini first, then Groq when Gemini fails
// for any reason (not set up, too slow, refused, quota, invalid answer). When both fail the last error
// is thrown, and the route answers 503. TODO(M9 step 7): the keyword fallback comes after Groq.
//
// The logs only say which provider answered or failed, and why (the kind and the HTTP status). They
// never hold the message of the client, the answer, a key or a model name.

type Provider = 'gemini' | 'groq';

async function attempt(
  provider: Provider,
  call: (contents: readonly GeminiContent[]) => Promise<ChatReply>,
  contents: readonly GeminiContent[],
): Promise<ChatReply | LlmError> {
  try {
    const reply = await call(contents);
    console.info('chat: the assistant answered', { provider });
    return reply;
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    console.error('chat: the model call failed', {
      provider,
      kind: error.kind,
      status: error.status,
    });
    return error;
  }
}

export async function askAssistant(contents: readonly GeminiContent[]): Promise<ChatReply> {
  const fromGemini = await attempt('gemini', callModel, contents);
  if (!(fromGemini instanceof LlmError)) return fromGemini;

  const fromGroq = await attempt('groq', callGroq, contents);
  if (!(fromGroq instanceof LlmError)) return fromGroq;

  throw fromGroq;
}
