import { createI18n } from '@/i18n';
import { assistantMessage, userMessage, type ChatAnswer, type ChatProvider } from '@/lib/chatbot';
import {
  MAX_CARDS,
  formatDistance,
  formatPrice,
  formatRating,
  formatReviews,
  metaParts,
  priceLabel,
  providerAccessibilityLabel,
  providersToShow,
} from '@/lib/chat-format';

const NBSP = ' ';

// The French dictionary: these tests check what the cards say in French.
const t = createI18n().getFixedT('fr');

const PROVIDER: ChatProvider = {
  id: 'p1',
  name: 'Nour Haddad',
  rating: 4.9,
  reviewCount: 12,
  distanceKm: 1.9,
  priceMin: 40,
};

const ANSWER: ChatAnswer = {
  conversationId: 'conv-1',
  reply: 'Hethom plombiers 9rab lik.',
  category: 'plumbing',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'derja',
  quickReplies: [],
  summary: null,
  providers: [PROVIDER],
};

describe('the numbers on a card', () => {
  it('writes the rating with one decimal and a comma', () => {
    expect(formatRating(4.9, 'fr')).toBe('4,9');
    expect(formatRating(5, 'fr')).toBe('5,0');
    expect(formatRating(4.25, 'fr')).toBe('4,3');
  });

  it('writes a price without decimals, or with three', () => {
    expect(formatPrice(t, 40)).toBe(`40${NBSP}DT`);
    expect(formatPrice(t, 12.5)).toBe(`12,500${NBSP}DT`);
  });

  it('writes a distance with one decimal under 10 km, then in whole kilometres', () => {
    expect(formatDistance(t, 1.9)).toBe(`1,9${NBSP}km`);
    expect(formatDistance(t, 0.4)).toBe(`0,4${NBSP}km`);
    expect(formatDistance(t, 12.4)).toBe(`12${NBSP}km`);
  });

  it('counts the reviews', () => {
    expect(formatReviews(t, 1)).toBe(`1${NBSP}avis`);
    expect(formatReviews(t, 12)).toBe(`12${NBSP}avis`);
  });
});

describe('the numbers follow the language', () => {
  const en = createI18n().getFixedT('en');
  const ar = createI18n().getFixedT('ar');

  it('rating: a comma in French and Arabic, a dot in English, Latin digits everywhere', () => {
    expect(formatRating(4.5, 'fr')).toBe('4,5');
    expect(formatRating(4.5, 'en')).toBe('4.5');
    expect(formatRating(4.5, 'ar')).toBe('4,5');
    expect(formatRating(5, 'en')).toBe('5.0');
  });

  it('prices and distances: the same separator, no thousands separator', () => {
    expect(formatPrice(t, 12.5, 'fr')).toBe(`12,500${NBSP}DT`);
    expect(formatPrice(en, 12.5, 'en')).toBe(`12.500${NBSP}DT`);
    expect(formatPrice(ar, 12.5, 'ar')).toBe(`12,500${NBSP}د.ت`);
    expect(formatPrice(en, 1500, 'en')).toBe(`1500${NBSP}DT`);
    expect(formatDistance(en, 1.9, 'en')).toBe(`1.9${NBSP}km`);
    expect(formatDistance(ar, 1.9, 'ar')).toBe(`1,9${NBSP}كم`);
  });

  it('the cards use the same language for the words and the numbers', () => {
    expect(metaParts(en, PROVIDER, 'en')).toEqual([
      `★${NBSP}4.9`,
      `12${NBSP}reviews`,
      `1.9${NBSP}km`,
    ]);
    expect(priceLabel(en, PROVIDER, 'en')).toBe(`from${NBSP}40${NBSP}DT`);
    expect(providerAccessibilityLabel(en, { ...PROVIDER, rating: 4.5 }, 'en')).toContain(
      'rated 4.5 out of 5',
    );
  });
});

describe('metaParts', () => {
  it('has the rating, the reviews and the distance', () => {
    expect(metaParts(t, PROVIDER)).toEqual([`★${NBSP}4,9`, `12${NBSP}avis`, `1,9${NBSP}km`]);
  });

  it('leaves the distance out when the client sent no position', () => {
    expect(metaParts(t, { ...PROVIDER, distanceKm: null })).toEqual([
      `★${NBSP}4,9`,
      `12${NBSP}avis`,
    ]);
  });

  it('shows no rating for a provider without reviews', () => {
    expect(metaParts(t, { ...PROVIDER, rating: 0, reviewCount: 0, distanceKm: null })).toEqual([
      "Pas encore d'avis",
    ]);
  });
});

describe('priceLabel', () => {
  it('starts with "dès"', () => {
    expect(priceLabel(t, PROVIDER)).toBe(`dès${NBSP}40${NBSP}DT`);
  });

  it('is null when no service has a price', () => {
    expect(priceLabel(t, { ...PROVIDER, priceMin: null })).toBeNull();
  });
});

describe('providerAccessibilityLabel', () => {
  it('says everything the card shows in one sentence', () => {
    expect(providerAccessibilityLabel(t, PROVIDER)).toBe(
      `Nour Haddad, note 4,9 sur 5, 12${NBSP}avis, à 1,9${NBSP}km, à partir de 40${NBSP}DT`,
    );
  });

  it('leaves out what is missing', () => {
    expect(
      providerAccessibilityLabel(t, {
        ...PROVIDER,
        reviewCount: 0,
        distanceKm: null,
        priceMin: null,
      }),
    ).toBe("Nour Haddad, Pas encore d'avis");
  });
});

describe('providersToShow', () => {
  it('gives the providers of an answer that suggests them', () => {
    expect(providersToShow(assistantMessage('a1', ANSWER))).toEqual([PROVIDER]);
  });

  it('keeps at most three', () => {
    const many = Array.from({ length: 5 }, (_, index) => ({ ...PROVIDER, id: `p${index}` }));
    const shown = providersToShow(assistantMessage('a1', { ...ANSWER, providers: many }));
    expect(shown).toHaveLength(MAX_CARDS);
    expect(shown.map((provider) => provider.id)).toEqual(['p0', 'p1', 'p2']);
  });

  it('gives nothing for an empty list', () => {
    expect(providersToShow(assistantMessage('a1', { ...ANSWER, providers: [] }))).toEqual([]);
  });

  it.each(['ask_more', 'answer', 'open_booking'] as const)('gives nothing for %s', (action) => {
    expect(providersToShow(assistantMessage('a1', { ...ANSWER, action }))).toEqual([]);
  });

  it('gives nothing for a message of the client', () => {
    expect(providersToShow(userMessage('u1', 'fuite'))).toEqual([]);
  });

  it('keeps the cards of every such message, not only the last (each message has its own answer)', () => {
    const first = assistantMessage('a1', ANSWER);
    const second = assistantMessage('a2', {
      ...ANSWER,
      providers: [{ ...PROVIDER, id: 'p2', name: 'Hédi Gharbi' }],
    });
    expect(providersToShow(first).map((provider) => provider.id)).toEqual(['p1']);
    expect(providersToShow(second).map((provider) => provider.id)).toEqual(['p2']);
  });
});
