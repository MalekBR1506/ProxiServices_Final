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
  vi.spyOn(console, 'warn').mockImplementation(() => {});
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

  it('gives the previous message of the client to the keyword fallback', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockRejectedValue(new LlmError('invalid_reply'));

    const answer = await askAssistant(contents, 'Fl koujina', '3andi mochkla fl sabbela');

    expect(answer).toMatchObject({ category: 'plumbing', action: 'suggest_providers' });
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

  it('warns in development, with the reason of each provider, when the fallback answers', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    providers.gemini.mockRejectedValue(new LlmError('request_failed', 404));
    providers.groq.mockRejectedValue(new LlmError('not_configured'));

    await askAssistant(contents, 'fuite d’eau');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('keyword fallback answered');
    expect(warn.mock.calls[0][0]).toContain('gemini: request_failed (HTTP 404)');
    expect(warn.mock.calls[0][0]).toContain('groq: not_configured');
    vi.unstubAllEnvs();
  });

  it('does not warn outside development, and not when an AI answered', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockRejectedValue(new LlmError('timeout'));
    await askAssistant(contents, 'fuite d’eau');

    vi.stubEnv('NODE_ENV', 'development');
    providers.gemini.mockResolvedValue(FROM_GEMINI);
    await askAssistant(contents, 'fuite d’eau');
    vi.unstubAllEnvs();

    expect(warn).not.toHaveBeenCalled();
  });

  it('answers with the keywords when Gemini fails and Groq is out of tokens (429)', async () => {
    providers.gemini.mockRejectedValue(new LlmError('timeout'));
    providers.groq.mockRejectedValue(new LlmError('rate_limited', 429));

    expect(await askAssistant(contents, 'fuite d’eau sous l’évier')).toMatchObject({
      category: 'plumbing',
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

// The script of the answer follows the script of the client's last message: Arabic letters in, Arabic
// letters out, Latin letters in, Latin letters out. A wrong script is asked again once with a hint, then
// the keyword fallback answers in the right script. The models are fakes.
describe('askAssistant: the script of the answer', () => {
  const ARABIC = /[؀-ۿ]/;
  const LATIN_DERJA: ChatReply = {
    ...FROM_GEMINI,
    reply: 'Fhemtek, 3andek l lavabo yo9tor. Hethom plombiers 9rab lik.',
    language: 'derja',
  };
  const ARABIC_DERJA: ChatReply = {
    ...FROM_GEMINI,
    reply: 'فهمتك، اللافابو يقطر. هاو الصنايعية القراب ليك.',
    language: 'derja',
  };
  const lastText = (call: number) => {
    const sent = providers.gemini.mock.calls[call][0] as { parts: { text: string }[] }[];
    return sent[sent.length - 1].parts[0].text;
  };

  it('keeps an Arabic answer to an Arabic message, with no second try', async () => {
    providers.gemini.mockResolvedValue(ARABIC_DERJA);

    expect(await askAssistant(contents, 'لافابو يقطر')).toBe(ARABIC_DERJA);
    expect(providers.gemini).toHaveBeenCalledTimes(1);
  });

  it('keeps a Latin answer to a Latin message, with no second try', async () => {
    providers.gemini.mockResolvedValue(LATIN_DERJA);

    expect(await askAssistant(contents, '3andi mochkla fel robinet')).toBe(LATIN_DERJA);
    expect(providers.gemini).toHaveBeenCalledTimes(1);
  });

  it('asks again once, with a correction hint, when an Arabic message gets a Latin answer', async () => {
    providers.gemini.mockResolvedValueOnce(LATIN_DERJA).mockResolvedValueOnce(ARABIC_DERJA);

    expect(await askAssistant(contents, 'لافابو يقطر')).toBe(ARABIC_DERJA);

    expect(providers.gemini).toHaveBeenCalledTimes(2);
    expect(lastText(0)).toBe('bonjour');
    expect(lastText(1)).toMatch(/^bonjour\n\n\[Correction: .*Arabic letters/);
  });

  it('asks again once when a Latin message gets an Arabic answer', async () => {
    providers.gemini.mockResolvedValueOnce(ARABIC_DERJA).mockResolvedValueOnce(LATIN_DERJA);

    expect(await askAssistant(contents, 'Fuite d’eau sous l’evier')).toBe(LATIN_DERJA);
    expect(lastText(1)).toMatch(/\[Correction: .*Latin letters/);
  });

  it('answers with the fallback template in Arabic letters when the second try is still Latin', async () => {
    providers.gemini.mockResolvedValue(LATIN_DERJA);

    const answer = await askAssistant(contents, 'عسلامة');

    expect(providers.gemini).toHaveBeenCalledTimes(2);
    expect(ARABIC.test(answer.reply)).toBe(true);
    expect(answer.action).toBe('ask_more');
    expect(console.info).toHaveBeenLastCalledWith('chat: the assistant answered', {
      provider: 'fallback',
    });
  });

  it('answers with the fallback template in Latin letters when the second try is still Arabic', async () => {
    providers.gemini.mockResolvedValue(ARABIC_DERJA);

    const answer = await askAssistant(contents, '3andi mochkla fel robinet');

    expect(ARABIC.test(answer.reply)).toBe(false);
    expect(answer.reply).toMatch(/^Fhemtek/);
  });

  it('answers with the fallback when the second try fails', async () => {
    providers.gemini
      .mockResolvedValueOnce(LATIN_DERJA)
      .mockRejectedValueOnce(new LlmError('timeout'));
    providers.groq.mockRejectedValue(new LlmError('timeout'));

    const answer = await askAssistant(contents, 'لافابو يقطر');

    expect(ARABIC.test(answer.reply)).toBe(true);
  });

  it('does not judge a message with no letter, such as a number', async () => {
    providers.gemini.mockResolvedValue(LATIN_DERJA);

    expect(await askAssistant(contents, '2')).toBe(LATIN_DERJA);
    expect(providers.gemini).toHaveBeenCalledTimes(1);
  });

  it('still gives an emergency answer in the right script when the AI keeps the wrong one', async () => {
    providers.gemini.mockResolvedValue(LATIN_DERJA);

    const answer = await askAssistant(contents, 'فما ريحة غاز في الكوزينة');

    expect(ARABIC.test(answer.reply)).toBe(true);
    expect(answer.reply).toMatch(/198/);
    expect(answer.urgency).toBe('urgent');
  });
});
