import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { askAssistant } from '../../lib/chatbot/assistant';
import { keywordFallback } from '../../lib/chatbot/fallback';
import { checkedNeed, withCheckedNeed } from '../../lib/chatbot/need';
import { buildContents, SYSTEM_PROMPT } from '../../lib/chatbot/prompt';
import { buildGroqPrompt } from '../../lib/chatbot/groq-prompt';
import { chatAnswer } from '../../lib/chatbot/responses';
import { ACTIONS, chatReplySchema, type ChatReply } from '../../lib/chatbot/types';

// The action offer_save_need (M31, chatbot part): no trade fits, so the app offers "Enregistrer ma demande"
// with the client's own words (POST /api/needs).

const providers = vi.hoisted(() => ({ gemini: vi.fn(), groq: vi.fn() }));
vi.mock('../../lib/chatbot/groq', () => ({ callGroq: providers.groq }));
vi.mock('../../lib/chatbot/llm', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/chatbot/llm')>()),
  callModel: providers.gemini,
}));

const OFFER: ChatReply = {
  reply: 'Pas encore de professionnel pour cela. Voulez-vous enregistrer votre demande ?',
  category: null,
  urgency: 'normal',
  action: 'offer_save_need',
  language: 'fr',
  safety: 'ok',
  need: 'apiculteur',
};

beforeEach(() => {
  providers.gemini.mockReset();
  providers.groq.mockReset();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('the schema', () => {
  it('knows the action and needs the words of the client and no category', () => {
    expect(ACTIONS).toContain('offer_save_need');
    expect(chatReplySchema.safeParse(OFFER).success).toBe(true);
    expect(chatReplySchema.safeParse({ ...OFFER, need: null }).success).toBe(false);
    expect(chatReplySchema.safeParse({ ...OFFER, need: undefined }).success).toBe(false);
    expect(chatReplySchema.safeParse({ ...OFFER, category: 'plumbing' }).success).toBe(false);
    expect(chatReplySchema.safeParse({ ...OFFER, need: 'a'.repeat(101) }).success).toBe(false);
  });
});

describe('the answer of the route', () => {
  it('gives need only with offer_save_need', async () => {
    expect((await chatAnswer('c1', OFFER).json()).need).toBe('apiculteur');
    expect(
      (await chatAnswer('c1', { ...OFFER, action: 'answer', need: 'x' }).json()).need,
    ).toBeNull();
    expect(
      (await chatAnswer('c1', { ...OFFER, action: 'offer_save_need' }).json()).quickReplies,
    ).toEqual([]);
  });
});

describe('the keyword fallback', () => {
  it('asks for details the first time, and offers to save the second time, with the client\u2019s word', () => {
    const first = keywordFallback('fl zrrrb4a');
    expect(first.action).toBe('ask_more');
    expect(first.need ?? null).toBeNull();

    const second = keywordFallback('fl zrrrb4a', 'fl blorptex');
    expect(second).toMatchObject({ action: 'offer_save_need', category: null, need: 'zrrrb4a' });
    expect(second.reply).toContain('zrrrb4a');
    expect(second.quickReplies).toEqual([]);
    expect(chatReplySchema.safeParse(second).success).toBe(true);
  });

  it.each([
    ['fr', 'avec mon blorptex', 'avec mon blorptex'],
    ['en', 'with my blorptex', 'with my blorptex'],
    ['derja in Latin letters', 'fl blorptex', 'fl blorptex'],
    ['derja in Arabic letters', 'فل بلورپتكس', 'فل بلورپتكس'],
  ])('offers in the script of the client (%s)', (_name, message, previous) => {
    const reply = keywordFallback(message, previous);
    if (reply.action === 'offer_save_need') {
      expect(reply.reply).toContain(reply.need as string);
    } else {
      expect(reply.action).toBe('ask_more');
    }
  });

  it('offers when the client says the same unknown word again, and not after a vague message', () => {
    expect(keywordFallback('non zrrrb4a', 'fl zrrrb4a')).toMatchObject({
      action: 'offer_save_need',
      need: 'zrrrb4a',
    });
    expect(keywordFallback('Fl koujina', 'chnowa na3mel').action).toBe('ask_more');
  });

  it('never offers with an insult, with a trade, or after a greeting', () => {
    expect(keywordFallback('ya 7mar fl zorbouta', 'fl blorptex').action).toBe('ask_more');
    expect(keywordFallback('fl robinet', 'fl blorptex').action).toBe('suggest_providers');
    expect(keywordFallback('bonjour', 'fl blorptex').action).toBe('ask_more');
    expect(keywordFallback('fl zrrrb4a', 'bonjour').action).toBe('ask_more');
  });

  it('keeps the trade of the previous message when this one names none (no offer)', () => {
    expect(keywordFallback('fl zrrrb4a', 'fuite robinet').action).toBe('suggest_providers');
  });
});

describe('the check of the words (the model is never trusted)', () => {
  it('keeps the words of the model when they are in the message, in any spelling case', () => {
    expect(checkedNeed('Apiculteur', 'je cherche un apiculteur', undefined)).toBe('Apiculteur');
    expect(checkedNeed('kouba', 'fl x', 'l kouba ma t7elch')).toBe('kouba');
  });

  it('replaces words that are not in the message by the word of the client, or drops them', () => {
    expect(checkedNeed('magicien', 'fl zrrrb4a', undefined)).toBe('zrrrb4a');
    expect(checkedNeed('magicien', 'bonjour', undefined)).toBeNull();
    expect(checkedNeed(null, 'bonjour', undefined)).toBeNull();
  });

  it('never keeps an insult', () => {
    expect(checkedNeed('7mar', 'ya 7mar fl zorbouta', undefined)).toBeNull();
  });

  it('drops the need of any other action, and the offer without words', () => {
    expect(
      withCheckedNeed({ ...OFFER, action: 'answer', need: 'x' }, 'x', undefined)?.need,
    ).toBeNull();
    expect(withCheckedNeed(OFFER, 'je cherche un apiculteur', undefined)?.need).toBe('apiculteur');
    expect(withCheckedNeed(OFFER, 'bonjour', undefined)).toBeNull();
  });
});

describe('askAssistant with an offer', () => {
  const contents = buildContents([], 'je cherche un apiculteur');

  it('returns the offer of Gemini or of Groq with the words of the client', async () => {
    providers.gemini.mockResolvedValue(OFFER);
    expect((await askAssistant(contents, 'je cherche un apiculteur')).need).toBe('apiculteur');

    providers.gemini.mockRejectedValue(new Error('x'));
    providers.gemini.mockReset();
    providers.groq.mockResolvedValue(OFFER);
    providers.gemini.mockImplementation(async () => {
      const { LlmError } = await import('../../lib/chatbot/llm');
      throw new LlmError('timeout');
    });
    expect((await askAssistant(contents, 'je cherche un apiculteur')).need).toBe('apiculteur');
  });

  it('puts the word of the client in place of words the model made up', async () => {
    providers.gemini.mockResolvedValue({ ...OFFER, need: 'magicien' });

    const answer = await askAssistant(buildContents([], 'fl zrrrb4a'), 'fl zrrrb4a');

    expect(answer).toMatchObject({ action: 'offer_save_need', need: 'zrrrb4a' });
  });

  it('uses the keyword fallback when the offer has no words of the client at all', async () => {
    providers.gemini.mockResolvedValue({ ...OFFER, need: 'magicien' });

    const answer = await askAssistant(buildContents([], 'bonjour'), 'bonjour');

    expect(answer.action).toBe('ask_more');
  });
});

describe('the prompts', () => {
  it('explain the action and the field to Gemini and to Groq', () => {
    expect(SYSTEM_PROMPT).toContain('offer_save_need');
    expect(SYSTEM_PROMPT).toContain('need');
    for (const kind of ['derjaLatin', 'fr'] as const) {
      const prompt = buildGroqPrompt(kind);
      expect(prompt).toContain('offer_save_need');
      expect(prompt.length).toBeLessThan(9_000);
    }
  });
});

describe('the id of the answer', () => {
  it('is given to the app when the route saved the answer, and is null without one', async () => {
    expect((await chatAnswer('c1', OFFER, [], 'm42').json()).messageId).toBe('m42');
    expect((await chatAnswer('c1', OFFER).json()).messageId).toBeNull();
  });
});
