import type { TFunction } from 'i18next';

import type { ChatMessage, ChatProvider } from '@/lib/chatbot';

// What the provider cards of the assistant say (docs/design/screens/09-assistant.png), as plain text so it
// is tested alone (__tests__/chat-format.test.ts). The words come from the dictionaries (`chat.card.*`,
// `units.currency`): every function that writes a word takes `t` first. The numbers keep Latin digits and
// a comma for decimals, in every language.

const NBSP = '\u00a0';

// The cards under an answer are at most these (the server sends up to 3).
export const MAX_CARDS = 3;

// Comma decimals, Latin digits, no thousands separator: "4,5".
function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

export function formatRating(average: number): string {
  return decimal(average, 1);
}

// "35 DT", and three decimals when there are some: "12,500 DT". The no-break space keeps them together.
export function formatPrice(t: TFunction, value: number): string {
  return `${decimal(value, Number.isInteger(value) ? 0 : 3)}${NBSP}${t('units.currency')}`;
}

// "1,9 km" under 10 km, then whole kilometres: "12 km".
export function formatDistance(t: TFunction, km: number): string {
  return t('chat.card.km', { value: decimal(km, km < 10 ? 1 : 0) }).replaceAll(' ', NBSP);
}

export function formatReviews(t: TFunction, count: number): string {
  return t('chat.card.reviews', { count }).replaceAll(' ', NBSP);
}

// The parts of the second line of the card, left to right: "★ 4,9", "12 avis", "1,9 km". A provider
// with no review has no rating to show, only "Pas encore d'avis". Nothing is shown for a distance that
// is not there.
export function metaParts(t: TFunction, provider: ChatProvider): string[] {
  const parts: string[] = [];
  if (provider.reviewCount > 0) {
    parts.push(`★${NBSP}${formatRating(provider.rating)}`, formatReviews(t, provider.reviewCount));
  } else {
    parts.push(t('chat.card.noReviews'));
  }
  if (provider.distanceKm !== null) parts.push(formatDistance(t, provider.distanceKm));
  return parts;
}

// The price on the right of the card: "dès 40 DT", or null when no service has a price.
export function priceLabel(t: TFunction, provider: ChatProvider): string | null {
  return provider.priceMin === null
    ? null
    : t('chat.card.fromPrice', { price: formatPrice(t, provider.priceMin) }).replaceAll(' ', NBSP);
}

// One sentence for screen readers (in French): "Nour Haddad, note 4,9 sur 5, 12 avis, à 1,9 km, à partir de 40 DT".
export function providerAccessibilityLabel(t: TFunction, provider: ChatProvider): string {
  const parts = [provider.name];
  if (provider.reviewCount > 0) {
    parts.push(
      t('chat.card.a11y.rating', { rating: formatRating(provider.rating) }),
      formatReviews(t, provider.reviewCount),
    );
  } else {
    parts.push(t('chat.card.noReviews'));
  }
  if (provider.distanceKm !== null) {
    parts.push(t('chat.card.a11y.distance', { distance: formatDistance(t, provider.distanceKm) }));
  }
  if (provider.priceMin !== null) {
    parts.push(t('chat.card.a11y.fromPrice', { price: formatPrice(t, provider.priceMin) }));
  }
  return parts.join(', ');
}

// The providers to show under a bubble: only an answer of the assistant that suggests providers, at most
// MAX_CARDS. An empty list shows nothing (the server already replaces the text in that case).
export function providersToShow(message: ChatMessage): ChatProvider[] {
  if (message.role !== 'assistant' || message.answer?.action !== 'suggest_providers') return [];
  return message.answer.providers.slice(0, MAX_CARDS);
}
