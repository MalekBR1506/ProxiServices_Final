import { searchProviders } from '@/lib/search/query';
import { lowestPriceMin } from '@/lib/search/sort';

import type { CategorySlug } from './types';

// The providers that the chatbot suggests (docs/chatbot.md, "What the bot does"). The bot does not rank
// them: this calls the search that already exists (lib/search/query.ts), so the usual ranking applies
// (nearest first when the client sent a position, otherwise best rated first) and so does every rule of
// that search, for example which providers are listed at all. Nothing is filtered here.

export const MAX_SUGGESTIONS = 3;

// What the app gets for each provider. Only these fields: no e-mail, no phone, no password hash.
export type SuggestedProvider = {
  id: string;
  name: string;
  rating: number;
  reviewCount: number;
  // Kilometres from the position of the client; null when the client did not send one.
  distanceKm: number | null;
  // The lowest `priceMin` of the services of the provider; null when no service has one.
  priceMin: number | null;
};

// The top 3 providers of a category. A search that fails or finds nothing gives [], never an error:
// the reply of the bot is still worth sending without a list.
export async function suggestProviders(
  category: CategorySlug,
  position?: { lat: number; lng: number },
): Promise<SuggestedProvider[]> {
  try {
    const { items } = await searchProviders({
      category,
      ...(position ? { lat: position.lat, lng: position.lng } : {}),
    });
    return items.slice(0, MAX_SUGGESTIONS).map((item) => ({
      id: item.id,
      name: item.name,
      rating: item.ratingAvg,
      reviewCount: item.ratingCount,
      distanceKm: 'distanceKm' in item ? item.distanceKm : null,
      priceMin: lowestPriceMin(item.services),
    }));
  } catch (error) {
    // Only the kind of error: it never contains the message of the client.
    console.error('chat: the search of providers failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return [];
  }
}
