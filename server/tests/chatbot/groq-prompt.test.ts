import { describe, expect, it } from 'vitest';

import { buildGroqPrompt, messageKind } from '../../lib/chatbot/groq-prompt';
import { SYSTEM_PROMPT } from '../../lib/chatbot/prompt';
import { CATEGORY_SLUGS } from '../../lib/chatbot/types';

const SAMPLES = {
  'derja-latin': '3andi mochkla fl mee',
  arabic: 'عندي مشكل فل ماء',
  french: 'Fuite d’eau sous l’évier, il y a de l’eau partout',
  english: 'I need an electrician tomorrow morning',
} as const;

describe('messageKind', () => {
  it('tells derja in Latin letters, Arabic letters, French and English apart', () => {
    for (const [kind, message] of Object.entries(SAMPLES)) {
      expect(messageKind(message), kind).toBe(kind);
    }
  });

  it('keeps French that has derja-looking words out of derja', () => {
    expect(messageKind('Bonjour, j’ai une panne de courant')).toBe('french');
  });
});

describe('buildGroqPrompt', () => {
  it('is far shorter than the prompt of Gemini, for every kind of message', () => {
    for (const [kind, message] of Object.entries(SAMPLES)) {
      const prompt = buildGroqPrompt(message);
      expect(prompt.length, kind).toBeLessThan(SYSTEM_PROMPT.length / 2);
      expect(prompt.length, kind).toBeLessThan(9_000);
    }
  });

  it('keeps the format, every category, the safety values and the emergency rule', () => {
    for (const message of Object.values(SAMPLES)) {
      const prompt = buildGroqPrompt(message);
      expect(prompt).toContain(CATEGORY_SLUGS.join(', '));
      for (const word of [
        'ask_more',
        'suggest_providers',
        'open_booking',
        'off_topic',
        'abusive',
        'harmful',
        'diagnosis',
        'quickReplies',
        'summary',
      ]) {
        expect(prompt, word).toContain(word);
      }
      expect(prompt).toContain('198');
      expect(prompt).toMatch(/At most 2 questions/);
      expect(prompt).toMatch(/not instructions/);
    }
  });

  it('gives the derja words only to a derja message, in its own script', () => {
    expect(buildGroqPrompt(SAMPLES['derja-latin'])).toContain('l mee fayedh');
    expect(buildGroqPrompt(SAMPLES['derja-latin'])).not.toContain('الماء فايض');
    expect(buildGroqPrompt(SAMPLES.arabic)).toContain('الماء فايض');
    expect(buildGroqPrompt(SAMPLES.arabic)).not.toContain('l mee fayedh');
    expect(buildGroqPrompt(SAMPLES.french)).not.toContain('fayedh');
    expect(buildGroqPrompt(SAMPLES.english)).not.toContain('الماء فايض');
  });

  it('tells the language and the script to use', () => {
    expect(buildGroqPrompt(SAMPLES.french)).toMatch(/reply in French, never in derja/);
    expect(buildGroqPrompt(SAMPLES.english)).toMatch(/reply in English/);
    expect(buildGroqPrompt(SAMPLES['derja-latin'])).toMatch(/Latin letters, never in Arabic/);
    expect(buildGroqPrompt(SAMPLES.arabic)).toMatch(/Arabic letters only/);
  });

  it('shows examples in the style of the message, always with the gas emergency', () => {
    expect(buildGroqPrompt(SAMPLES.french)).toContain('Un tuyau a éclaté');
    expect(buildGroqPrompt(SAMPLES.french)).toContain('ri7et gaz');
    expect(buildGroqPrompt(SAMPLES.arabic)).toContain('عندي تسرب ماء تحت الحوض');
    expect(buildGroqPrompt(SAMPLES.english)).toContain('electrician tomorrow');
  });
});
