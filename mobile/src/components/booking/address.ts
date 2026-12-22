import { formatCoordinates } from '../provider/location';
import type { PickedPlace } from '../map-picker/picker';
import { ADDRESS_MAX } from './form';

// The address of a booking from the place chosen on the map (MapPicker). A booking has no
// coordinates, only the text `address` (5 to 191 characters), so:
// - a suggestion ("La Marsa, Tunis") gives its label, which the client can still complete by hand;
// - a pin placed by hand has no name, so it gives its coordinates with a short text in front (the
//   provider can paste them in a maps app). A real address will replace it with the reverse
//   geocoding of the server (lib/geo, placeOf).
// `handText` is the translated "Position sur la carte : {{coordinates}}".
export function addressFromPlace(
  place: PickedPlace,
  handText: (coordinates: string) => string,
): string {
  const text = place.label ?? handText(formatCoordinates(place));
  return text.trim().slice(0, ADDRESS_MAX);
}

// The route params that carry the chosen address back to the booking form. `pickedAt` makes two
// picks of the same text two different events.
export function pickedParams(
  address: string,
  now: number,
): { pickedAddress: string; pickedAt: string } {
  return { pickedAddress: address, pickedAt: String(now) };
}

// What the booking form must do with its params: the new address, or null when there is none or it
// was already put in the field (`lastAt` is the `pickedAt` already applied).
export function pickedAddressToApply(address: string, at: string, lastAt: string): string | null {
  const text = address.trim();
  return text === '' || at === '' || at === lastAt ? null : text.slice(0, ADDRESS_MAX);
}
