import { haversineKm, type Point } from '@/lib/search/distance';

// The arrival time shown to the client when the provider is on the way (docs/bookings.md). There is
// no routing service: the time comes from the straight-line distance (haversine, the same as the
// search) and an average speed in the traffic of Greater Tunis.

export const AVERAGE_SPEED_KMH = 25;

// Minutes to go from `from` to `to`, rounded up and never less than 1.
export function estimateMinutes(from: Point, to: Point): number {
  const minutes = (haversineKm(from, to) / AVERAGE_SPEED_KMH) * 60;
  return Math.max(1, Math.ceil(minutes));
}
