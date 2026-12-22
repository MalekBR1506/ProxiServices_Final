import { keywordFallback } from './fallback';
import { callGroq } from './groq';
import { LlmError, callModel } from './llm';
import type { GeminiContent } from './prompt';
import { withCheckedNeed } from './need';
import { replyMatchesScript, scriptHint } from './reply-script';
import type { ChatReply } from './types';

// Who answers the client (docs/chatbot.md, "Method" and "Fallback"): Gemini first, then Groq when Gemini
// fails for any reason (not set up, too slow, refused, quota, invalid answer), then the keyword fallback
// when Groq fails too. So the client always gets an answer: this function never throws an LlmError.
//
// An AI answer is also checked for its script: a client who writes in Arabic letters must get Arabic
// letters back (and the reverse). A wrong script is asked again once with a correction hint, and if it is
// still wrong the keyword fallback answers in the right script.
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

type Chain = { reply: ChatReply } | { gemini: LlmError; groq: LlmError };

// Gemini, then Groq.
async function askModels(contents: readonly GeminiContent[]): Promise<Chain> {
  const fromGemini = await attempt('gemini', callModel, contents);
  if (!(fromGemini instanceof LlmError)) return { reply: fromGemini };

  const fromGroq = await attempt('groq', callGroq, contents);
  if (!(fromGroq instanceof LlmError)) return { reply: fromGroq };

  return { gemini: fromGemini, groq: fromGroq };
}

// The same conversation with the hint added to the last message of the client.
function withScriptHint(contents: readonly GeminiContent[], message: string): GeminiContent[] {
  const last = contents[contents.length - 1];
  if (!last) return [...contents];
  return [
    ...contents.slice(0, -1),
    { role: last.role, parts: [{ text: last.parts[0].text + scriptHint(message) }] },
  ];
}

function answerWithFallback(message: string, previous: string | undefined, why: string): ChatReply {
  const provider: Provider = 'fallback';
  const reply = keywordFallback(message, previous);
  console.info('chat: the assistant answered', { provider });
  warnFallback(why);
  return reply;
}

// `contents` is what the models read (the history and the new message). `message` is the new message
// alone, already masked: the script of the answer is checked against it. The keyword fallback reads it and,
// when it names no trade, the previous message of the client (`previousUserMessage`, from the history).
export async function askAssistant(
  contents: readonly GeminiContent[],
  message: string,
  previousUserMessage?: string,
): Promise<ChatReply> {
  const first = await askModels(contents);
  if (!('reply' in first)) {
    return answerWithFallback(message, previousUserMessage, reasons(first.gemini, first.groq));
  }
  if (replyMatchesScript(message, first.reply.reply)) {
    return checkNeed(first.reply, message, previousUserMessage, 'gemini or groq');
  }

  console.warn('chat: the answer is in the wrong script, asking again once');
  const second = await askModels(withScriptHint(contents, message));
  if ('reply' in second && replyMatchesScript(message, second.reply.reply)) {
    return checkNeed(second.reply, message, previousUserMessage, 'gemini or groq');
  }

  return answerWithFallback(
    message,
    previousUserMessage,
    'the AI answered in the wrong script twice',
  );
}

// An offer to save a need is kept only with the words of the client (lib/chatbot/need.ts). Without them
// the keyword fallback asks for details instead.
function checkNeed(
  reply: ChatReply,
  message: string,
  previousUserMessage: string | undefined,
  why: string,
): ChatReply {
  const checked = withCheckedNeed(reply, message, previousUserMessage);
  if (checked !== null) return checked;
  return answerWithFallback(
    message,
    previousUserMessage,
    `${why}: offer_save_need without words of the client`,
  );
}

function reasons(gemini: LlmError, groq: LlmError): string {
  const reason = ({ kind, status }: LlmError) => (status ? `${kind} (HTTP ${status})` : kind);
  return `gemini: ${reason(gemini)}; groq: ${reason(groq)}`;
}

// In development only: a loud line when the saved templates answer instead of an AI, with the reason, so
// a bad key or a wrong model name is noticed at once and not mistaken for the AI. Nothing about the
// client or a key is in it.
function warnFallback(why: string): void {
  if (process.env.NODE_ENV !== 'development') return;
  console.warn(`chat: WARNING the keyword fallback answered, no AI did. ${why}`);
}
