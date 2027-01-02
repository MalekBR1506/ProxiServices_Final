import { api } from './api';

// The public page of one provider: GET /api/providers/{id} (docs/api-contract.md, "Public provider").
// Only what the API really sends: no photo, no phone, no email, no years of experience.

export type ProviderCategory = {
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
};

export type ProviderService = {
  id: string;
  title: string;
  // What the service is, "" when the provider wrote nothing.
  description: string;
  // In DT. `null` when the provider gave no price.
  priceMin: number | null;
  priceMax: number | null;
  // In minutes, or null.
  durationMin: number | null;
};

export type ProviderReview = {
  id: string;
  // 1 to 5.
  rating: number;
  comment: string;
  // The first name of the client only (the server never sends more).
  authorName: string;
  // ISO date, UTC.
  createdAt: string;
  // The public reply of the provider and the date of its first version, null until there is one.
  reply: string | null;
  replyAt: string | null;
};

// How many reviews gave this number of stars.
export type RatingCount = { stars: number; count: number };

export type PublicProvider = {
  // The id of the provider profile.
  id: string;
  name: string;
  bio: string;
  delegation: string;
  latitude: number | null;
  longitude: number | null;
  // 0 when there is no review yet (ratingCount is then 0 too).
  ratingAvg: number;
  ratingCount: number;
  categories: ProviderCategory[];
  services: ProviderService[];
  // One entry per star, from 5 to 1 (count 0 when nobody gave it): the bars of the rating summary.
  ratingBreakdown: RatingCount[];
  // The 10 latest reviews, newest first. Empty when the provider has no review.
  reviews: ProviderReview[];
  // "En pause": the page opens but the provider can not be booked. `pausedUntil` is the end of the
  // pause (ISO date), null when there is none. Optional: an older server does not send them.
  paused?: boolean;
  pausedUntil?: string | null;
};

// Rejects with an ApiError: 404 NOT_FOUND for an unknown id or a provider that is not listed.
export function fetchProvider(id: string, signal?: AbortSignal): Promise<PublicProvider> {
  return api.get<PublicProvider>(`/api/providers/${encodeURIComponent(id)}`, { signal });
}

// A paused provider can not be booked for now ("Indisponible pour le moment").
export function isProviderPaused(provider: Pick<PublicProvider, 'paused'>): boolean {
  return provider.paused === true;
}

// The lowest `priceMin` of the services, or null when none of them has one ("à partir de ...").
export function lowestPrice(services: readonly ProviderService[]): number | null {
  const prices = services.flatMap((service) =>
    service.priceMin === null ? [] : [service.priceMin],
  );
  return prices.length === 0 ? null : Math.min(...prices);
}
