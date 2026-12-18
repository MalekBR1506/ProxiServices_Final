import { pluralForm, type AppLocale } from '@/lib/locale';

import { categoryName } from '@/components/home/trades';

import { searchStrings } from './strings';
import type { ProviderListItem, ProviderService } from './types';

// Locale tags for the digits and separators: comma decimals in French and Arabic, always Latin digits
// (the digits of Tunisia).
const NUMBER_LOCALE: Record<AppLocale, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  ar: 'ar-TN-u-nu-latn',
};

export function formatNumber(value: number, decimals: number, locale: AppLocale): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

// The lowest priceMin of the services (the same rule as the "price" sort of the search), or null when
// no service has a price.
export function lowestPriceMin(services: readonly ProviderService[]): number | null {
  const prices = services.flatMap((service) =>
    service.priceMin === null ? [] : [service.priceMin],
  );
  return prices.length > 0 ? Math.min(...prices) : null;
}

// "35 DT", and three decimals when there are some: "12,500 DT" (a no-break space keeps them together).
export function formatPrice(value: number, locale: AppLocale): string {
  const decimals = Number.isInteger(value) ? 0 : 3;
  return `${formatNumber(value, decimals, locale)} ${searchStrings[locale].currency}`;
}

export function formatRating(average: number, locale: AppLocale): string {
  return formatNumber(average, 1, locale);
}

// "1,9 km".
export function formatDistance(km: number, locale: AppLocale): string {
  return `${formatNumber(km, 1, locale)} ${searchStrings[locale].km}`;
}

// "212 avis", "1 avis", "Aucun avis" (and the same in Arabic, English).
export function reviewsLabel(count: number, locale: AppLocale): string {
  return searchStrings[locale].reviews[pluralForm(count, locale)].replace('{n}', String(count));
}

// What a provider card shows, ready to display. Every field that the API can not give (or that is
// empty) is null, and the card hides that line instead of inventing a value.
export type ProviderSummary = Readonly<{
  name: string;
  categorySlug: string | null;
  categoryName: string | null;
  // No review yet: `rating` and `reviews` are null and `isNew` is true.
  rating: string | null;
  reviews: string | null;
  isNew: boolean;
  distance: string | null;
  price: string | null;
  priceFrom: string | null;
  // The delegation (the neighbourhood); years of experience are not in the API.
  area: string | null;
  // The bio, for the one-line description.
  description: string | null;
}>;

function textOrNull(value: string): string | null {
  const text = value.trim();
  return text === '' ? null : text;
}

export function summarizeProvider(provider: ProviderListItem, locale: AppLocale): ProviderSummary {
  const category = provider.categories[0] ?? null;
  const rated = provider.ratingCount > 0;
  const lowest = lowestPriceMin(provider.services);
  const price = lowest === null ? null : formatPrice(lowest, locale);

  return {
    name: provider.name,
    categorySlug: category?.slug ?? null,
    categoryName: category ? categoryName(category, locale) : null,
    rating: rated ? formatRating(provider.ratingAvg, locale) : null,
    reviews: rated ? reviewsLabel(provider.ratingCount, locale) : null,
    isNew: !rated,
    distance:
      provider.distanceKm === undefined ? null : formatDistance(provider.distanceKm, locale),
    price,
    priceFrom: price === null ? null : searchStrings[locale].priceFrom.replace('{price}', price),
    area: textOrNull(provider.delegation),
    description: textOrNull(provider.bio),
  };
}

// The label a screen reader reads for a whole card.
export function providerAccessibilityLabel(summary: ProviderSummary, locale: AppLocale): string {
  const strings = searchStrings[locale];
  return [
    summary.name,
    summary.categoryName,
    summary.rating === null
      ? strings.newProvider
      : strings.ratingLabel.replace('{rating}', summary.rating),
    summary.reviews,
    summary.distance,
    summary.priceFrom,
    summary.area,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
}
