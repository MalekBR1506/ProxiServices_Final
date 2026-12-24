import { searchProviders } from '@/lib/search/query';
import { lowestPriceMin } from '@/lib/search/sort';

import { freeStarts, nextFreeTime } from './availability';
import type { CategorySlug } from './types';
import type { When } from './when';

// The providers that the chatbot suggests (docs/chatbot.md, "What the bot does"). The bot does not rank
// them: this calls the search that already exists (lib/search/query.ts) with the smart ranking
// (sort=best: distance, rating and the signals we have), so every rule of that search applies, for
// example which providers are listed at all. Each provider says why it is there (`reasons`). Only the
// availability filter below removes providers, and only when the client said when.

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
  // Why the provider is in the list: 'near', 'top_rated', 'available_today' (the ranking).
  reasons: string[];
  // The first free time of the provider when the client said when (an ISO date); null otherwise.
  freeAt: string | null;
};

type SearchItem = Awaited<ReturnType<typeof searchProviders>>['items'][number];

function toSuggestion(item: SearchItem, freeAt: Date | null = null): SuggestedProvider {
  return {
    id: item.id,
    name: item.name,
    rating: item.ratingAvg,
    reviewCount: item.ratingCount,
    distanceKm: 'distanceKm' in item ? item.distanceKm : null,
    priceMin: lowestPriceMin(item.services),
    reasons: [...((item as { reasons?: readonly string[] }).reasons ?? [])],
    freeAt: freeAt ? freeAt.toISOString() : null,
  };
}

// The top 3 providers of a category. A search that fails or finds nothing gives [], never an error:
// the reply of the bot is still worth sending without a list.
export async function suggestProviders(
  category: CategorySlug,
  position?: { lat: number; lng: number },
): Promise<SuggestedProvider[]> {
  try {
    const { items } = await searchProviders({
      category,
      sort: 'best',
      ...(position ? { lat: position.lat, lng: position.lng } : {}),
    });
    return items.slice(0, MAX_SUGGESTIONS).map((item) => toSuggestion(item));
  } catch (error) {
    // Only the kind of error: it never contains the message of the client.
    console.error('chat: the search of providers failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return [];
  }
}

export type AvailableSuggestions = {
  providers: SuggestedProvider[];
  // When nobody is free: the nearest free time of the best providers in the next days, or null.
  nextFreeAt: Date | null;
};

// The best providers of the category who are free when the client said ("now", "today", "tomorrow";
// "flexible" filters nothing). Only providers that are free are returned. When nobody is, `nextFreeAt`
// is the nearest free time. A search that fails gives nobody and no time, never an error.
export async function suggestAvailableProviders(
  category: CategorySlug,
  when: When,
  position?: { lat: number; lng: number },
  now: Date = new Date(),
): Promise<AvailableSuggestions> {
  if (when === 'flexible') {
    return { providers: await suggestProviders(category, position), nextFreeAt: null };
  }
  try {
    const { items } = await searchProviders({
      category,
      sort: 'best',
      ...(position ? { lat: position.lat, lng: position.lng } : {}),
    });
    const free = await freeStarts(
      items.map((item) => item.id),
      when,
      now,
    );
    const providers = items
      .filter((item) => free.has(item.id))
      .slice(0, MAX_SUGGESTIONS)
      .map((item) => toSuggestion(item, free.get(item.id) ?? null));
    if (providers.length > 0) return { providers, nextFreeAt: null };
    return {
      providers: [],
      nextFreeAt: await nextFreeTime(
        items.map((item) => item.id),
        now,
      ),
    };
  } catch (error) {
    console.error('chat: the availability search failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
    return { providers: [], nextFreeAt: null };
  }
}
