import { LLM_ATTEMPTS, LlmError, parseReply } from './llm';
import { SYSTEM_PROMPT, type GeminiContent } from './prompt';
import type { ChatReply } from './types';

// The backup provider of the chatbot: Groq, used when Gemini fails (docs/chatbot.md, "Method"). It has
// the same interface and the same errors as llm.ts (callModel), so the route can use either. There is
// no SDK: Groq speaks the OpenAI chat completions protocol, a plain `fetch` is enough.
// The key and the model come from the environment of the server (GROQ_API_KEY, GROQ_MODEL). Nothing
// here writes the message of the client or the key anywhere: an error only says what went wrong.

// The whole call to Groq, with its retry, must end within this time (the deadline of Gemini is in llm.ts).
export const GROQ_TIMEOUT_MS = 8_000;

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Longer than any valid answer (the reply is at most 600 characters), short enough to stay far below
// the free limit of tokens per minute.
const MAX_COMPLETION_TOKENS = 1024;

// Low: the task is to classify and to follow a format, not to be creative.
const TEMPERATURE = 0.3;

function readSetting(name: 'GROQ_API_KEY' | 'GROQ_MODEL'): string | null {
  const value = process.env[name]?.trim();
  return value || null;
}

// The conversation in the OpenAI format: the roles are `user` and `assistant` (Gemini says `model`),
// and the system prompt comes first.
function toMessages(contents: readonly GeminiContent[]) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...contents.map(({ role, parts }) => ({
      role: role === 'model' ? 'assistant' : 'user',
      content: parts[0].text,
    })),
  ];
}

// The text of the first choice, if the body has the shape of a chat completion.
function textOf(body: unknown): string | undefined {
  const choices = (body as { choices?: unknown } | null)?.choices;
  if (!Array.isArray(choices)) return undefined;
  const content = (choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content;
  return typeof content === 'string' ? content : undefined;
}

// true when a 400 of Groq says `json_validate_failed`: the model wrote something that is not a JSON
// object (often a plain text, in the style of the earlier answers). It is a bad answer, not a bad request,
// so asking again can work. Only the code is read; the body, which holds the text, is never kept.
async function isJsonValidateFailed(response: Response): Promise<boolean> {
  try {
    const body: unknown = await response.json();
    return (body as { error?: { code?: unknown } } | null)?.error?.code === 'json_validate_failed';
  } catch {
    return false;
  }
}

// Sends the conversation to Groq and returns its answer, valid. The answer is asked as a JSON object
// (`json_object`: valid JSON, but no schema, so the fields are described in the system prompt) and is
// checked with the zod schema of ChatReply: the model is never trusted. An invalid answer is asked
// once more; a second one throws LlmError('invalid_reply'). An HTTP 400 `json_validate_failed` (Groq itself
// could not make a JSON object out of what the model wrote) counts as an invalid answer. Other failures
// throw at once, and the whole call, retry included, ends within GROQ_TIMEOUT_MS.
export async function callGroq(contents: readonly GeminiContent[]): Promise<ChatReply> {
  const apiKey = readSetting('GROQ_API_KEY');
  const model = readSetting('GROQ_MODEL');
  if (!apiKey || !model) throw new LlmError('not_configured');

  const body = JSON.stringify({
    model,
    messages: toMessages(contents),
    response_format: { type: 'json_object' },
    temperature: TEMPERATURE,
    max_completion_tokens: MAX_COMPLETION_TOKENS,
  });
  // One deadline for the whole call, retry included.
  const signal = AbortSignal.timeout(GROQ_TIMEOUT_MS);

  for (let attempt = 1; attempt <= LLM_ATTEMPTS; attempt += 1) {
    let text: string | undefined;
    try {
      const response = await fetch(GROQ_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body,
        signal,
      });
      if (!response.ok) {
        if (response.status === 400 && (await isJsonValidateFailed(response))) continue;
        throw new LlmError('request_failed', response.status);
      }
      text = textOf(await response.json());
    } catch (error) {
      if (error instanceof LlmError) throw error;
      // The cause is not kept: it could carry the request. Only the kind is.
      if (signal.aborted) throw new LlmError('timeout');
      throw new LlmError('request_failed');
    }

    const reply = parseReply(text);
    if (reply) return reply;
  }

  throw new LlmError('invalid_reply');
}
