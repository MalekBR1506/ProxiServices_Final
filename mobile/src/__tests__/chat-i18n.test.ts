import { createI18n } from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  formatDistance,
  metaParts,
  priceLabel,
  providerAccessibilityLabel,
} from '@/lib/chat-format';
import type { ChatProvider } from '@/lib/chatbot';

// Every text of the assistant screen (chat.tsx and components/chatbot/) comes from the dictionaries.

// "chat.card.reviews_one" and "chat.card.reviews_other" are forms of "chat.card.reviews".
const PLURAL_FORM = /_(zero|one|two|few|many|other)$/;

function chatKeys(dictionary: { chat: unknown }): string[] {
  const walk = (value: unknown, prefix: string): string[] =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).flatMap(([key, child]) => walk(child, `${prefix}.${key}`))
      : [prefix];
  return walk(dictionary.chat, 'chat');
}

const baseKeys = (dictionary: { chat: unknown }) =>
  [...new Set(chatKeys(dictionary).map((key) => key.replace(PLURAL_FORM, '')))].sort();

const provider: ChatProvider = {
  id: 'p1',
  name: 'Nour Haddad',
  rating: 4.9,
  reviewCount: 12,
  distanceKm: 1.9,
  priceMin: 40,
};

describe('the chat texts in the dictionaries', () => {
  it('have the same chat keys in French, Arabic and English', () => {
    const french = baseKeys(fr);

    expect(french.length).toBeGreaterThan(30);
    expect(baseKeys(ar)).toEqual(french);
    expect(baseKeys(en)).toEqual(french);
  });

  it('have the keys the screen reads', () => {
    for (const key of [
      'chat.title',
      'chat.subtitle',
      'chat.languages',
      'chat.assistant',
      'chat.input.placeholder',
      'chat.input.label',
      'chat.input.send',
      'chat.quickReplies',
      'chat.typing',
      'chat.bubble.you',
      'chat.bubble.assistant',
      'chat.bubble.said',
      'chat.card.fromPrice',
      'chat.card.km',
      'chat.card.noReviews',
    ]) {
      expect(chatKeys(fr)).toContain(key);
    }
  });

  it('are Arabic letters in ar.json, and the six plural forms of the reviews exist', () => {
    for (const key of chatKeys(ar)) {
      // "{{who}}: {{text}}" is only placeholders: the same in every language.
      if (key === 'chat.bubble.said') continue;
      const text = key
        .split('.')
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], ar);
      expect(text).toMatch(/[\u0600-\u06FF]/);
      expect((text as string).replaceAll(/{{\w+}}/g, '')).not.toMatch(/[A-Za-z]/);
    }
    for (const form of ['zero', 'one', 'two', 'few', 'many', 'other']) {
      expect(chatKeys(ar)).toContain(`chat.card.reviews_${form}`);
    }
  });

  it('have a title and a send label that differ in each language', () => {
    expect(new Set([fr.chat.input.send, en.chat.input.send, ar.chat.input.send]).size).toBe(3);
    expect(new Set([fr.chat.title, en.chat.title, ar.chat.title]).size).toBe(3);
  });
});

describe('the provider cards in each language', () => {
  const i18n = createI18n();

  it('English', () => {
    const t = i18n.getFixedT('en');
    expect(metaParts(t, provider, 'en')).toEqual(['★\u00a04.9', '12\u00a0reviews', '1.9\u00a0km']);
    expect(metaParts(t, { ...provider, reviewCount: 1, distanceKm: null }, 'en')[1]).toBe(
      '1\u00a0review',
    );
    expect(priceLabel(t, provider, 'en')).toBe('from\u00a040\u00a0DT');
    expect(providerAccessibilityLabel(t, provider, 'en')).toBe(
      'Nour Haddad, rated 4.9 out of 5, 12\u00a0reviews, 1.9\u00a0km away, from 40\u00a0DT',
    );
  });

  it('Arabic uses the Arabic forms, with Latin digits', () => {
    const t = i18n.getFixedT('ar');
    expect(metaParts(t, { ...provider, reviewCount: 2 }, 'ar')[1]).toBe('تقييمان');
    expect(metaParts(t, provider, 'ar')[1]).toBe('12\u00a0تقييمًا');
    expect(formatDistance(t, 1.9, 'ar')).toBe('1,9\u00a0كم');
    expect(priceLabel(t, provider, 'ar')).toContain('40');
    expect(metaParts(t, { ...provider, reviewCount: 0, distanceKm: null })).toEqual([
      'لا توجد تقييمات بعد',
    ]);
  });
});
