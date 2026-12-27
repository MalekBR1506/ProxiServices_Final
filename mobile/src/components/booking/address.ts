import { ADDRESS_MAX } from './form';

// The address of a booking, from the place chosen on the map (MapPicker) and the optional details
// (floor, door, landmark). A booking has no coordinates, only the text `address` (5 to 191
// characters): the name of the place that GET /api/geo/place or the search gave ("Avenue Farhat
// Hached, Mégrine, Ben Arous"), then " — " and the details.

const SEPARATOR = ' — ';

// Empty while no place is chosen: the details alone are not an address. The details are cut first when
// the text is too long, so the place always stays.
export function composeAddress(place: string, details: string): string {
  const where = place.trim();
  if (where === '') return '';
  const more = details.trim();
  if (more === '') return where.slice(0, ADDRESS_MAX);
  return `${where}${SEPARATOR}${more}`.slice(0, ADDRESS_MAX);
}

// The route params that carry the chosen place back to the booking form. `pickedAt` makes two picks of
// the same text two different events.
export function pickedParams(
  address: string,
  now: number,
): { pickedAddress: string; pickedAt: string } {
  return { pickedAddress: address, pickedAt: String(now) };
}

// What the booking form must do with its params: the new place, or null when there is none or it was
// already put in the form (`lastAt` is the `pickedAt` already applied).
export function pickedAddressToApply(address: string, at: string, lastAt: string): string | null {
  const text = address.trim();
  return text === '' || at === '' || at === lastAt ? null : text.slice(0, ADDRESS_MAX);
}
