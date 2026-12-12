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

    expect(await askAssistant(contents, 'bonjour')).toBe(FROM_GEMINI);
    expect(providers.groq).not.toHaveBeenCalled();
  });

  it('sends the same conversation to the provider it asks', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockResolvedValue(FROM_GROQ);

    await askAssistant(contents, 'bonjour');

    expect(providers.gemini).toHaveBeenCalledWith(contents);
    expect(providers.groq).toHaveBeenCalledWith(contents);
  });

  it('returns the answer of Groq when Gemini fails', async () => {
    providers.gemini.mockRejectedValue(new LlmError('request_failed', 503));
    providers.groq.mockResolvedValue(FROM_GROQ);

    expect(await askAssistant(contents, 'bonjour')).toBe(FROM_GROQ);
  });

  it('returns the keyword fallback when both fail, and logs provider fallback', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockRejectedValue(new LlmError('invalid_reply'));

    const answer = await askAssistant(contents, 'ri7et gaz fel cuisine');

    expect(answer).toMatchObject({ urgency: 'urgent', category: null, action: 'answer' });
    expect(answer.safety).toBe('ok');
    expect(console.info).toHaveBeenCalledWith('chat: the assistant answered', {
      provider: 'fallback',
    });
  });

  it('asks more when the fallback finds no category', async () => {
    providers.gemini.mockRejectedValue(new LlmError('not_configured'));
    providers.groq.mockRejectedValue(new LlmError('not_configured'));

    expect(await askAssistant(contents, 'bonjour')).toMatchObject({
      action: 'ask_more',
      category: null,
    });
  });

  it('does not hide a bug: an error that is not an LlmError is thrown at once, Groq is not asked', async () => {
    const bug = new TypeError('a bug in our code');
    providers.gemini.mockRejectedValue(bug);

    await expect(askAssistant(contents, 'bonjour')).rejects.toBe(bug);
    expect(providers.groq).not.toHaveBeenCalled();
  });
});
