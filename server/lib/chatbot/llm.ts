import { GoogleGenAI } from '@google/genai';

import { SYSTEM_PROMPT, type GeminiContent } from './prompt';
import { chatReplyJsonSchema, chatReplySchema, type ChatReply } from './types';

// The call to Gemini (docs/chatbot.md, "Method"). The key and the model come from the environment of
// the server (LLM_API_KEY, LLM_MODEL): they are never sent to the app and never put in an error.
// Nothing in this file writes the message of the client or the key anywhere: an error only says what
// went wrong, with a `kind`, and the answer of the model is only read, never repeated.

// The whole call to Gemini, with its retry, must end within this time. Short on purpose: when Gemini is
// slow, the client should not wait: Groq (its own deadline, groq.ts) answers instead.
export const GEMINI_TIMEOUT_MS = 8_000;

// The model is asked twice at most: once, and once more when its answer is not valid.
export const LLM_ATTEMPTS = 2;

export type LlmErrorKind =
  // LLM_API_KEY or LLM_MODEL is empty: the assistant is not set up on this server.
  | 'not_configured'
  // No answer within the deadline of the provider (GEMINI_TIMEOUT_MS, GROQ_TIMEOUT_MS).
  | 'timeout'
  // Gemini refused or could not be reached (bad key, quota, network, server error).
  | 'request_failed'
  // Groq answered 429 (limit of tokens per minute) and the wait was too long, or it happened twice.
  | 'rate_limited'
  // The model answered twice with something that is not a valid ChatReply.
  | 'invalid_reply';

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  // The HTTP status of Gemini when there was one (only for `request_failed`), to help the logs.
  readonly status?: number;

  constructor(kind: LlmErrorKind, status?: number) {
    super(`The assistant model failed: ${kind}`);
    this.name = 'LlmError';
    this.kind = kind;
    this.status = status;
  }
}

function readSetting(name: 'LLM_API_KEY' | 'LLM_MODEL'): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

// The status code of a failed Gemini call, if the SDK gave one (its ApiError has a numeric `status`).
function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

// The text of the answer parsed and validated, or null when it is not a valid ChatReply. Shared with
// the backup provider (groq.ts): both are checked by the same schema.
export function parseReply(text: string | undefined): ChatReply | null {
  if (!text) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = chatReplySchema.safeParse(json);
  return result.success ? result.data : null;
}

// Sends the conversation (see buildContents in prompt.ts) to Gemini and returns its answer, valid.
// The system prompt is added here. The answer is asked as JSON with the schema of ChatReply, and is
// checked again with the zod schema: the model is never trusted. An invalid answer is asked once more;
// a second invalid answer throws an LlmError('invalid_reply'). Other failures throw at once.
export async function callModel(contents: readonly GeminiContent[]): Promise<ChatReply> {
  const apiKey = readSetting('LLM_API_KEY');
  const model = readSetting('LLM_MODEL');
  if (!apiKey || !model) throw new LlmError('not_configured');

  const client = new GoogleGenAI({ apiKey });
  // One deadline for the whole call, retry included.
  const signal = AbortSignal.timeout(GEMINI_TIMEOUT_MS);

  for (let attempt = 1; attempt <= LLM_ATTEMPTS; attempt += 1) {
    let text: string | undefined;
    try {
      const response = await client.models.generateContent({
        model,
        contents: [...contents],
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseJsonSchema: chatReplyJsonSchema,
          // No thinking: the answer is a short JSON, and thinking only adds seconds. 0 turns it off on the
          // 2.5 Flash models (2.5 Pro can not, its minimum is 128): see docs/chatbot.md.
          thinkingConfig: { thinkingBudget: 0 },
          abortSignal: signal,
        },
      });
      text = response.text;
    } catch (error) {
      // The cause is not kept: it could carry the request. Only the kind and the status are.
      if (signal.aborted) throw new LlmError('timeout');
      throw new LlmError('request_failed', statusOf(error));
    }

    const reply = parseReply(text);
    if (reply) return reply;
  }

  throw new LlmError('invalid_reply');
}
