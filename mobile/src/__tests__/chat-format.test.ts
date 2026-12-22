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
    expect(formatRating(4.9)).toBe('4,9');
    expect(formatRating(5)).toBe('5,0');
    expect(formatRating(4.25)).toBe('4,3');
  });

  it('writes a price without decimals, or with three', () => {
    expect(formatPrice(40)).toBe(`40${NBSP}DT`);
    expect(formatPrice(12.5)).toBe(`12,500${NBSP}DT`);
  });

  it('writes a distance with one decimal under 10 km, then in whole kilometres', () => {
    expect(formatDistance(1.9)).toBe(`1,9${NBSP}km`);
    expect(formatDistance(0.4)).toBe(`0,4${NBSP}km`);
    expect(formatDistance(12.4)).toBe(`12${NBSP}km`);
  });

  it('counts the reviews', () => {
    expect(formatReviews(1)).toBe(`1${NBSP}avis`);
    expect(formatReviews(12)).toBe(`12${NBSP}avis`);
  });
});

describe('metaParts', () => {
  it('has the rating, the reviews and the distance', () => {
    expect(metaParts(PROVIDER)).toEqual([`★${NBSP}4,9`, `12${NBSP}avis`, `1,9${NBSP}km`]);
  });

  it('leaves the distance out when the client sent no position', () => {
    expect(metaParts({ ...PROVIDER, distanceKm: null })).toEqual([`★${NBSP}4,9`, `12${NBSP}avis`]);
  });

  it('shows no rating for a provider without reviews', () => {
    expect(metaParts({ ...PROVIDER, rating: 0, reviewCount: 0, distanceKm: null })).toEqual([
      "Pas encore d'avis",
    ]);
  });
});

describe('priceLabel', () => {
  it('starts with "dès"', () => {
    expect(priceLabel(PROVIDER)).toBe(`dès${NBSP}40${NBSP}DT`);
  });

  it('is null when no service has a price', () => {
    expect(priceLabel({ ...PROVIDER, priceMin: null })).toBeNull();
  });
});

describe('providerAccessibilityLabel', () => {
  it('says everything the card shows in one sentence', () => {
    expect(providerAccessibilityLabel(PROVIDER)).toBe(
      `Nour Haddad, note 4,9 sur 5, 12${NBSP}avis, à 1,9${NBSP}km, à partir de 40${NBSP}DT`,
    );
  });

  it('leaves out what is missing', () => {
    expect(
      providerAccessibilityLabel({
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
