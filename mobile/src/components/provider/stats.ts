import type { Stat } from '@/components/ui/StatRow';
import { lowestPrice, type PublicProvider } from '@/lib/providers';

import type { ProviderStrings } from './strings';

// The stats of the row, from what the API sends: the rating, the number of services and the lowest
// price. A stat without data is left out, never invented (no distance, no response time: not in the API).
export function providerStats(provider: PublicProvider, strings: ProviderStrings): Stat[] {
  const { ratingAvg, ratingCount, services } = provider;
  const lowest = lowestPrice(services);
  const rating: Stat =
    ratingCount > 0
      ? {
          value: strings.rating(ratingAvg),
          label: `${ratingCount} ${strings.statReviews(ratingCount)}`,
        }
      : { value: '–', label: strings.statNoReview };
  return [
    rating,
    { value: String(services.length), label: strings.statServices(services.length) },
    ...(lowest === null ? [] : [{ value: strings.amount(lowest), label: strings.statFrom }]),
  ];
}
