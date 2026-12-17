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
};

// Rejects with an ApiError: 404 NOT_FOUND for an unknown id or a provider that is not listed.
export function fetchProvider(id: string, signal?: AbortSignal): Promise<PublicProvider> {
  return api.get<PublicProvider>(`/api/providers/${encodeURIComponent(id)}`, { signal });
}

// The lowest `priceMin` of the services, or null when none of them has one ("à partir de ...").
export function lowestPrice(services: readonly ProviderService[]): number | null {
  const prices = services.flatMap((service) =>
    service.priceMin === null ? [] : [service.priceMin],
  );
  return prices.length === 0 ? null : Math.min(...prices);
}
