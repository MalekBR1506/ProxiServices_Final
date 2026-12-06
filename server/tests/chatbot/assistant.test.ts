import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { askAssistant } from '../../lib/chatbot/assistant';
import { LlmError } from '../../lib/chatbot/llm';
import { buildContents } from '../../lib/chatbot/prompt';
import type { ChatReply } from '../../lib/chatbot/types';

// The two providers are replaced by fakes: this file only tests the order and the errors.
const providers = vi.hoisted(() => ({ gemini: vi.fn(), groq: vi.fn() }));
vi.mock('../../lib/chatbot/groq', () => ({ callGroq: providers.groq }));
vi.mock('../../lib/chatbot/llm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/chatbot/llm')>()),
  callModel: providers.gemini,
}));

const FROM_GEMINI: ChatReply = {
  reply: 'De Gemini',
  category: null,
  urgency: 'low',
  action: 'answer',
  language: 'fr',
  safety: 'ok',
};
const FROM_GROQ: ChatReply = { ...FROM_GEMINI, reply: 'De Groq' };
const contents = buildContents([], 'bonjour');

beforeEach(() => {
  providers.gemini.mockReset();
  providers.groq.mockReset();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('askAssistant', () => {
  it('returns the answer of Gemini and does not call Groq', async () => {
    providers.gemini.mockResolvedValue(FROM_GEMINI);

    expect(await askAssistant(contents)).toBe(FROM_GEMINI);
    expect(providers.groq).not.toHaveBeenCalled();
  });

  it('sends the same conversation to the provider it asks', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockResolvedValue(FROM_GROQ);

    await askAssistant(contents);

    expect(providers.gemini).toHaveBeenCalledWith(contents);
    expect(providers.groq).toHaveBeenCalledWith(contents);
  });

  it('returns the answer of Groq when Gemini fails', async () => {
    providers.gemini.mockRejectedValue(new LlmError('request_failed', 503));
    providers.groq.mockResolvedValue(FROM_GROQ);

    expect(await askAssistant(contents)).toBe(FROM_GROQ);
  });

  it('throws the error of Groq, the last one, when both fail', async () => {
    const fromGroq = new LlmError('invalid_reply');
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockRejectedValue(fromGroq);

    await expect(askAssistant(contents)).rejects.toBe(fromGroq);
  });

  it('does not hide a bug: an error that is not an LlmError is thrown at once, Groq is not asked', async () => {
    const bug = new TypeError('a bug in our code');
    providers.gemini.mockRejectedValue(bug);

    await expect(askAssistant(contents)).rejects.toBe(bug);
    expect(providers.groq).not.toHaveBeenCalled();
  });
});
