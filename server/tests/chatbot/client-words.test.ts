import { describe, expect, it } from 'vitest';

import { clientWord, keywordFallback } from '../../lib/chatbot/fallback';
import { buildGroqPrompt } from '../../lib/chatbot/groq-prompt';
import { SYSTEM_PROMPT } from '../../lib/chatbot/prompt';
import { chatReplySchema } from '../../lib/chatbot/types';

// The client's own words: the models reuse them (prompt rule), and the keyword fallback, which can not
// reason, asks for more details with the word of the client between quotes.

describe('the rule in the prompt of Gemini', () => {
  it('says to reuse the word of the client, never a synonym, and that it wins over the style guide', () => {
    expect(SYSTEM_PROMPT).toContain("CLIENT'S OWN WORDS");
    expect(SYSTEM_PROMPT).toMatch(/reuse the client's own word/);
    expect(SYSTEM_PROMPT).toMatch(/never a synonym/);
    expect(SYSTEM_PROMPT).toMatch(/wins over the style guide/);
    expect(SYSTEM_PROMPT).toContain('"robinet"');
    expect(SYSTEM_PROMPT).toContain('"kouba"');
  });

  it('says to ask one short question with the unknown word between quotes when unsure', () => {
    expect(SYSTEM_PROMPT).toMatch(/reason from the whole conversation/);
    expect(SYSTEM_PROMPT).toContain('Tqoul "X", y3ni fel mee wala fel dhaw ?');
    expect(SYSTEM_PROMPT).toMatch(/counts in the limit of 2/);
  });

  it('says never to repeat an insult, not even between quotes', () => {
    expect(SYSTEM_PROMPT).toMatch(
      /Never repeat an insult or a vulgar word of the client, not even between quotes/,
    );
  });

  it('comes before the style guide', () => {
    expect(SYSTEM_PROMPT.indexOf("CLIENT'S OWN WORDS")).toBeLessThan(
      SYSTEM_PROMPT.indexOf('DERJA WORDS: a style guide'),
    );
  });
});

describe('the rule in the short prompt of Groq', () => {
  it.each(['3andi mochkla fl mee', 'عندي مشكل فل ماء', 'Fuite d’eau', 'I need an electrician'])(
    'is there for %s',
    (message) => {
      const prompt = buildGroqPrompt(message);
      expect(prompt).toMatch(/Reuse the client's own word/);
      expect(prompt).toContain('Tqoul "X", y3ni fel mee wala fel dhaw ?');
      expect(prompt).toMatch(/Never repeat an insult, not even between quotes/);
    },
  );
});

describe('clientWord', () => {
  it.each([
    ['3andi mochkla fl zorbouta', 'zorbouta'],
    ['عندي مشكل في المقصّ', 'المقصّ'],
    ['3andi mochkla fl el zorbouta', 'zorbouta'],
    ['J’ai un problème avec le Bidule', 'Bidule'],
    ['I have a problem with my gizmo', 'gizmo'],
  ])('%s → %s (the spelling of the client)', (message, expected) => {
    expect(clientWord(message)).toBe(expected);
  });

  it('is null when there is no usable word', () => {
    expect(clientWord('3andi mochkla')).toBeNull();
    expect(clientWord('3andi mochkla fel dar')).toBeNull();
    expect(clientWord('Hello there')).toBeNull();
    expect(clientWord('zorbouta')).toBeNull();
    expect(clientWord('')).toBeNull();
    expect(clientWord('12 34')).toBeNull();
  });

  it('is null for a long message (the bot does not guess which word matters)', () => {
    expect(clientWord('un deux trois quatre cinq six sept huit neuf dix')).toBeNull();
  });

  it('never gives a word of a message that holds an insult', () => {
    expect(clientWord('ya 7mar fl zorbouta')).toBeNull();
    expect(clientWord('Ce truc avec le gizmo de merde')).toBeNull();
    expect(clientWord('انت حمار في زوربوطة')).toBeNull();
  });
});

describe('keywordFallback with a word it does not know', () => {
  it('asks in derja (Latin) with the word of the client between quotes', () => {
    const answer = keywordFallback('3andi mochkla fl zorbouta');

    expect(answer.reply).toBe('Tqoul "zorbouta", y3ni fel mee wala fel dhaw ?');
    expect(answer).toMatchObject({ action: 'ask_more', category: null, safety: 'ok' });
    expect(chatReplySchema.safeParse(answer).success).toBe(true);
  });

  it('asks in derja (Arabic letters) with the word as written', () => {
    const answer = keywordFallback('عندي مشكل فل زوربوطة');

    expect(answer.reply).toBe('تقول "زوربوطة"، يعني فل ماء ولا فل ضو ؟');
    expect(answer.language).toBe('derja');
  });

  it('asks in French and in English', () => {
    expect(keywordFallback('J’ai un souci avec mon Bidule').reply).toContain('« Bidule »');
    expect(keywordFallback('I have a problem with my gizmo').reply).toContain('"gizmo"');
  });

  it('keeps the quick replies of the trades', () => {
    expect(keywordFallback('3andi mochkla fl zorbouta').quickReplies?.length).toBeGreaterThan(0);
  });

  it('does not repeat an insult: the generic question is asked', () => {
    const answer = keywordFallback('ya 7mar 3andi mochkla fl zorbouta');

    expect(answer.reply).not.toContain('7mar');
    expect(answer.reply).not.toContain('zorbouta');
    expect(answer.action).toBe('ask_more');
  });

  it('asks the generic question when there is no word to repeat', () => {
    expect(keywordFallback('3andi mochkla').reply).toMatch(/^Chnowa l mochkla/);
  });

  it('does not quote a greeting', () => {
    expect(keywordFallback('bonjour').reply).not.toContain('«');
  });

  it('still finds a trade when the message has a known word (no question)', () => {
    expect(keywordFallback('3andi mochkla fl robinet').action).toBe('suggest_providers');
  });
});
