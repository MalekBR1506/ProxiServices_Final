import type { Point } from './distance';

// Is a point in Tunisia? APPROXIMATE: the repository has no border data, so this is a rectangle
// around the country (mainland, Djerba, Kerkennah and La Galite), not the real border. It refuses
// points that are clearly abroad (Europe, Lampedusa, Pantelleria, Algiers, Tripoli...), but it still
// accepts a strip of eastern Algeria, of western Libya and of the sea that are inside the rectangle.
// Replace it with the real border (a polygon from an official source) when one is added to the repo.
//
// The limits are the extreme points of Tunisia rounded outwards: south about 30.24 N (Borj El
// Khadra), north about 37.54 N (La Galite), west about 7.52 E, east about 11.60 E (Ras Jedir).
export const TUNISIA_BOUNDS = {
  minLatitude: 30.2,
  maxLatitude: 37.6,
  minLongitude: 7.5,
  maxLongitude: 11.65,
} as const;

export function isInTunisia({ latitude, longitude }: Point): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= TUNISIA_BOUNDS.minLatitude &&
    latitude <= TUNISIA_BOUNDS.maxLatitude &&
    longitude >= TUNISIA_BOUNDS.minLongitude &&
    longitude <= TUNISIA_BOUNDS.maxLongitude
  );
}

// 400 OUTSIDE_TUNISIA: the position sent is not in Tunisia (see isInTunisia). The app only works in
// Tunisia, so a provider base, a job address or a search centre abroad is refused.
export function outsideTunisiaResponse(): Response {
  return Response.json(
    { error: { code: 'OUTSIDE_TUNISIA', message: 'This position is outside Tunisia.' } },
    { status: 400 },
  );
}
