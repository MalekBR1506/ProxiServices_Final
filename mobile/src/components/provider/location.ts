import { delegationCentre } from '@/lib/delegations';

// The location of the provider (latitude and longitude of the profile): validation, where the map
// starts, the texts, and the "Ma position" request, without React, so they are tested in
// __tests__/provider-location.test.ts.

export type Coordinates = Readonly<{ latitude: number; longitude: number }>;

// The centre of Greater Tunis: where the map starts when there is no saved point and no delegation.
export const GREATER_TUNIS: Coordinates = { latitude: 36.8065, longitude: 10.1815 };

export const locationStrings = {
  button: 'Choisir sur la carte',
  none: "Aucune position choisie pour l'instant.",
  title: 'Choisir ma position',
  back: 'Retour',
  hint: 'Touchez la carte pour placer le repère, ou déplacez-le.',
  chosen: 'Position choisie',
  confirm: 'Confirmer cette position',
  myPosition: 'Ma position',
  locating: 'Recherche de votre position…',
  map: 'Carte de choix de la position',
  pin: 'Votre position',
  invalid: 'Cette position est invalide. Choisissez un autre point sur la carte.',
  denied:
    "Vous avez refusé l'accès à la position. Touchez la carte pour placer le repère vous-même.",
  blocked:
    "L'accès à la position est bloqué. Autorisez-le dans les réglages du téléphone, ou touchez la carte.",
  failed: "Votre position n'a pas pu être trouvée. Réessayez, ou touchez la carte.",
} as const;

export function isValidCoordinates(value: unknown): value is Coordinates {
  if (typeof value !== 'object' || value === null) return false;
  const { latitude, longitude } = value as Record<string, unknown>;
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

// About 10 cm: more digits than that mean nothing for a provider's position.
export function roundCoordinates(value: Coordinates): Coordinates {
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  return { latitude: round(value.latitude), longitude: round(value.longitude) };
}

// The saved point of a profile, or null while the provider has none (both must be there).
export function coordinatesOf(profile: {
  latitude?: number | null;
  longitude?: number | null;
}): Coordinates | null {
  const candidate = { latitude: profile.latitude, longitude: profile.longitude };
  return isValidCoordinates(candidate) ? candidate : null;
}

// Where the map starts: the point already chosen or saved, else the centre of the delegation, else
// Greater Tunis. `zoomed` tells the map to start close (a precise point) or wide (a delegation).
export function startingPoint(
  point: Coordinates | null,
  delegation: string | null,
): { centre: Coordinates; zoomed: boolean } {
  if (point !== null) return { centre: point, zoomed: true };
  const centre = delegation === null ? null : delegationCentre(delegation);
  return centre === null ? { centre: GREATER_TUNIS, zoomed: false } : { centre, zoomed: false };
}

// The delta of the region of the map: a point is shown close, a delegation or the city wide.
export function regionFor(start: { centre: Coordinates; zoomed: boolean }) {
  const delta = start.zoomed ? 0.01 : 0.08;
  return { ...start.centre, latitudeDelta: delta, longitudeDelta: delta };
}

// The coordinates for the text under the button, for example "36.80020, 10.18580".
export function formatCoordinates(value: Coordinates): string {
  return `${value.latitude.toFixed(5)}, ${value.longitude.toFixed(5)}`;
}

// The point given back to the edit form as route params (text only), and read again. Anything that is
// not a valid point gives null.
export function toParams(value: Coordinates): { lat: string; lng: string } {
  return { lat: String(value.latitude), lng: String(value.longitude) };
}

export function fromParams(lat: unknown, lng: unknown): Coordinates | null {
  if (
    typeof lat !== 'string' ||
    typeof lng !== 'string' ||
    lat.trim() === '' ||
    lng.trim() === ''
  ) {
    return null;
  }
  const candidate = { latitude: Number(lat), longitude: Number(lng) };
  return isValidCoordinates(candidate) ? candidate : null;
}

// What of expo-location the request needs, so a test can give a fake one.
export type LocationApi = Readonly<{
  requestForegroundPermissionsAsync: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  getCurrentPositionAsync: (options?: {
    accuracy?: number;
  }) => Promise<{ coords: { latitude: number; longitude: number } }>;
  // The last position the phone knows, at once (or null). Optional: a fake without it still works.
  getLastKnownPositionAsync?: (options?: {
    maxAge?: number;
    requiredAccuracy?: number;
  }) => Promise<{ coords: { latitude: number; longitude: number } } | null>;
}>;

// A last known position this recent (2 minutes) and this exact (150 m) is good enough to show the pin
// at once, while the precise position is still being read.
export const QUICK_MAX_AGE_MS = 120_000;
export const QUICK_ACCURACY_M = 150;

export type LocateResult =
  { ok: true; point: Coordinates } | { ok: false; reason: 'denied' | 'blocked' | 'failed' };

// "Ma position": asks the permission, then reads the position. Never throws: a refusal is `denied`
// (the user can be asked again) or `blocked` (only the phone settings can change it), anything else
// that goes wrong is `failed`.
export async function locateMe(
  location: LocationApi,
  // For example { accuracy: Location.Accuracy.High } for a position to the street. `onQuickPoint` gets
  // the last known position as soon as the permission is given (when there is a recent one), before the
  // precise position, which can take ten seconds or more.
  options?: { accuracy?: number; onQuickPoint?: (point: Coordinates) => void },
): Promise<LocateResult> {
  try {
    const permission = await location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { ok: false, reason: permission.canAskAgain ? 'denied' : 'blocked' };
    }
    if (options?.onQuickPoint && location.getLastKnownPositionAsync) {
      try {
        const last = await location.getLastKnownPositionAsync({
          maxAge: QUICK_MAX_AGE_MS,
          requiredAccuracy: QUICK_ACCURACY_M,
        });
        const quick = last === null ? null : roundCoordinates(last.coords);
        if (quick !== null && isValidCoordinates(quick)) options.onQuickPoint(quick);
      } catch {
        // No quick point: the precise position below still comes.
      }
    }
    const position = await location.getCurrentPositionAsync(
      options?.accuracy === undefined ? undefined : { accuracy: options.accuracy },
    );
    const point = roundCoordinates(position.coords);
    return isValidCoordinates(point) ? { ok: true, point } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export function locateFailureMessage(reason: 'denied' | 'blocked' | 'failed'): string {
  return locationStrings[reason];
}
