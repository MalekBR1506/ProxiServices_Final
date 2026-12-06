import { keywordFallback } from './fallback';
import { callGroq } from './groq';
import { LlmError, callModel } from './llm';
import type { GeminiContent } from './prompt';
import type { ChatReply } from './types';

// Who answers the client (docs/chatbot.md, "Method" and "Fallback"): Gemini first, then Groq when Gemini
// fails for any reason (not set up, too slow, refused, quota, invalid answer), then the keyword fallback
// when Groq fails too. So the client always gets an answer: this function never throws an LlmError.
//
// The logs only say which provider answered or failed, and why (the kind and the HTTP status). They
// never hold the message of the client, the answer, a key or a model name.

type Provider = 'gemini' | 'groq' | 'fallback';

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

// `contents` is what the models read (the history and the new message). `message` is the new message
// alone, already masked: it is all the keyword fallback reads.
export async function askAssistant(
  contents: readonly GeminiContent[],
  message: string,
): Promise<ChatReply> {
  const fromGemini = await attempt('gemini', callModel, contents);
  if (!(fromGemini instanceof LlmError)) return fromGemini;

  const fromGroq = await attempt('groq', callGroq, contents);
  if (!(fromGroq instanceof LlmError)) return fromGroq;

  const provider: Provider = 'fallback';
  const reply = keywordFallback(message);
  console.info('chat: the assistant answered', { provider });
  return reply;
}
