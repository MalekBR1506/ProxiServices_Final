import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { askAssistant } from '../../lib/chatbot/assistant';
import { LlmError } from '../../lib/chatbot/llm';
import { buildContents } from '../../lib/chatbot/prompt';
import { replyMatchesScript } from '../../lib/chatbot/reply-script';
import type { ChatReply } from '../../lib/chatbot/types';

// M11: the order of the providers and the script of the answer. The two providers are replaced by fakes.
// (The private diagnosis is tested in chat-route.test.ts, for Gemini and for Groq.)
const providers = vi.hoisted(() => ({ gemini: vi.fn(), groq: vi.fn() }));
vi.mock('../../lib/chatbot/groq', () => ({ callGroq: providers.groq }));
vi.mock('../../lib/chatbot/llm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/chatbot/llm')>()),
  callModel: providers.gemini,
}));

const reply = (text: string): ChatReply => ({
  reply: text,
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'fr',
  safety: 'ok',
});
const contents = buildContents([], 'fuite d’eau sous l’évier');

beforeEach(() => {
  providers.gemini.mockReset();
  providers.groq.mockReset();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the order of the providers: Gemini, then Groq, then the keywords', () => {
  it('asks Gemini before Groq, and each one once', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockResolvedValue(reply('De Groq'));

    await askAssistant(contents, 'fuite d’eau sous l’évier');

    expect(providers.gemini).toHaveBeenCalledTimes(1);
    expect(providers.groq).toHaveBeenCalledTimes(1);
    expect(providers.gemini.mock.invocationCallOrder[0]).toBeLessThan(
      providers.groq.mock.invocationCallOrder[0],
    );
  });

  it('uses the keywords only when both fail, and then still finds the trade', async () => {
    providers.gemini.mockRejectedValue(new LlmError('request_failed', 503));
    providers.groq.mockRejectedValue(new LlmError('request_failed', 429));

    const answer = await askAssistant(contents, 'fuite d’eau sous l’évier');

    expect(answer).toMatchObject({ category: 'plumbing', action: 'suggest_providers' });
    expect(providers.gemini).toHaveBeenCalledTimes(1);
    expect(providers.groq).toHaveBeenCalledTimes(1);
  });

  it('never asks Groq when Gemini answers in the right script', async () => {
    providers.gemini.mockResolvedValue(reply('De Gemini'));

    await askAssistant(contents, 'fuite d’eau sous l’évier');

    expect(providers.groq).not.toHaveBeenCalled();
  });

  it('survives every kind of failure of the two providers', async () => {
    const kinds = ['not_configured', 'timeout', 'request_failed', 'invalid_reply'] as const;
    for (const gemini of kinds) {
      for (const groq of kinds) {
        providers.gemini.mockReset().mockRejectedValue(new LlmError(gemini));
        providers.groq.mockReset().mockRejectedValue(new LlmError(groq));

        const answer = await askAssistant(contents, 'bonjour');

        expect(answer.reply.length, `${gemini}/${groq}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('the script of the answer follows the message', () => {
  it.each([
    ['عندي مشكل فل ماء', 'فهمتك، عندك مشكل فل ماء', true],
    ['عندي مشكل فل ماء', 'Fhemtek, 3andek mochkla fl mee', false],
    ['3andi mochkla fl mee', 'Fhemtek, 3andek mochkla fl mee', true],
    ['3andi mochkla fl mee', 'فهمتك', false],
    ['Fuite d’eau sous l’évier', 'Je vous montre les plombiers.', true],
    ['Fuite d’eau sous l’évier', 'فهمتك', false],
  ])('%s → %s: %s', (message, answer, expected) => {
    expect(replyMatchesScript(message, answer)).toBe(expected);
  });
});
