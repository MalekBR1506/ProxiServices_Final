import type { Href } from 'expo-router';

import { lowestPrice, type PublicProvider } from '@/lib/providers';
import type { Role } from '@/lib/session';

import type { ProviderStrings } from './strings';

// Only a client books. A provider or an admin who opens the page of a provider sees no booking bar
// (the lowest price is still in the stats row), and nobody logged out can open the page at all.
export function canBook(role: Role | null | undefined): boolean {
  return role === 'CLIENT';
}

// The price of the bottom bar: "À partir de" above the lowest `priceMin` of the services. Null when no
// service has a price: the bar then has only the button, and no price is made up.
export function dockPrice(
  provider: Pick<PublicProvider, 'services'>,
  strings: ProviderStrings,
): { label: string; value: string } | null {
  const lowest = lowestPrice(provider.services);
  return lowest === null ? null : { label: strings.fromLabel, value: strings.amount(lowest) };
}

// The booking screen (app/(app)/booking/new.tsx).
export function bookingHref(providerId: string): Href {
  return { pathname: '/booking/new', params: { providerId } };
}
