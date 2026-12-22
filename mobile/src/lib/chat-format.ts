import type { ChatMessage, ChatProvider } from '@/lib/chatbot';

// What the provider cards of the assistant say (docs/design/screens/09-assistant.png), as plain text so it
// is tested alone (__tests__/chat-format.test.ts). French for now, like the rest of the chat screen; the
// words are kept together in CHAT_PROVIDER_STRINGS so they can move to the i18n files in one step.

export const CHAT_PROVIDER_STRINGS = {
  from: 'dès',
  currency: 'DT',
  km: 'km',
  reviewOne: 'avis',
  reviewMany: 'avis',
  noReviews: "Pas encore d'avis",
  ratingOutOf: 'sur 5',
  rating: 'note',
  at: 'à',
  fromPrice: 'à partir de',
} as const;

const NBSP = ' ';
const strings = CHAT_PROVIDER_STRINGS;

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
export function formatPrice(value: number): string {
  return `${decimal(value, Number.isInteger(value) ? 0 : 3)}${NBSP}${strings.currency}`;
}

// "1,9 km" under 10 km, then whole kilometres: "12 km".
export function formatDistance(km: number): string {
  return `${decimal(km, km < 10 ? 1 : 0)}${NBSP}${strings.km}`;
}

export function formatReviews(count: number): string {
  return `${count}${NBSP}${count === 1 ? strings.reviewOne : strings.reviewMany}`;
}

// The parts of the second line of the card, left to right: "★ 4,9", "12 avis", "1,9 km". A provider
// with no review has no rating to show, only "Pas encore d'avis". Nothing is shown for a distance that
// is not there.
export function metaParts(provider: ChatProvider): string[] {
  const parts: string[] = [];
  if (provider.reviewCount > 0) {
    parts.push(`★${NBSP}${formatRating(provider.rating)}`, formatReviews(provider.reviewCount));
  } else {
    parts.push(strings.noReviews);
  }
  if (provider.distanceKm !== null) parts.push(formatDistance(provider.distanceKm));
  return parts;
}

// The price on the right of the card: "dès 40 DT", or null when no service has a price.
export function priceLabel(provider: ChatProvider): string | null {
  return provider.priceMin === null
    ? null
    : `${strings.from}${NBSP}${formatPrice(provider.priceMin)}`;
}

// One sentence for screen readers: "Nour Haddad, note 4,9 sur 5, 12 avis, à 1,9 km, à partir de 40 DT".
export function providerAccessibilityLabel(provider: ChatProvider): string {
  const parts = [provider.name];
  if (provider.reviewCount > 0) {
    parts.push(
      `${strings.rating} ${formatRating(provider.rating)} ${strings.ratingOutOf}`,
      formatReviews(provider.reviewCount),
    );
  } else {
    parts.push(strings.noReviews);
  }
  if (provider.distanceKm !== null)
    parts.push(`${strings.at} ${formatDistance(provider.distanceKm)}`);
  if (provider.priceMin !== null)
    parts.push(`${strings.fromPrice} ${formatPrice(provider.priceMin)}`);
  return parts.join(', ');
}

// The providers to show under a bubble: only an answer of the assistant that suggests providers, at most
// MAX_CARDS. An empty list shows nothing (the server already replaces the text in that case).
export function providersToShow(message: ChatMessage): ChatProvider[] {
  if (message.role !== 'assistant' || message.answer?.action !== 'suggest_providers') return [];
  return message.answer.providers.slice(0, MAX_CARDS);
}
