// A provider as GET /api/providers sends it (server/lib/search/query.ts, `toItem`). `id` is the id of
// the provider profile (the one provider/[id] and the booking use). There is no photo, no years of
// experience and no availability in the API yet: the cards do not show them.
export type ProviderCategory = Readonly<{
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
}>;

export type ProviderService = Readonly<{
  id: string;
  title: string;
  priceMin: number | null;
  priceMax: number | null;
  durationMin: number | null;
}>;

export type ProviderListItem = Readonly<{
  id: string;
  name: string;
  bio: string;
  // The governorate (TUNIS, SFAX...) and the area name, derived by the server from the position.
  // The old `delegation` holds the same value as `area` ('' when unknown).
  governorate?: string | null;
  area?: string | null;
  delegation: string;
  latitude: number | null;
  longitude: number | null;
  ratingAvg: number;
  ratingCount: number;
  categories: readonly ProviderCategory[];
  services: readonly ProviderService[];
  // Only when the request has a position (lat and lng).
  distanceKm?: number;
}>;
