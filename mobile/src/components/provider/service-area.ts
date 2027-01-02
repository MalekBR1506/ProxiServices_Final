import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { getAppLocale, type AppLocale } from '@/lib/locale';

import type { Coordinates } from './location';

// "Zone d'intervention" (R15): the zone a provider works in, a circle or a polygon, saved with PUT
// /api/provider/profile (`serviceArea`, docs/api-contract.md "Update the profile"). Without React, so
// it is tested in __tests__/service-area.test.ts. The points are [longitude, latitude] (GeoJSON), like
// the server; the map works with { latitude, longitude }.

export const RADIUS_MIN_KM = 5;
export const RADIUS_MAX_KM = 50;
export const RADIUS_DEFAULT_KM = 10;
export const POLYGON_MIN_POINTS = 3;
export const POLYGON_MAX_POINTS = 50;

export type LngLat = [number, number];
export type CircleArea = { type: 'circle'; center: LngLat; radiusKm: number };
export type PolygonArea = { type: 'Polygon'; coordinates: LngLat[][] };
export type ServiceArea = CircleArea | PolygonArea;
export type AreaMode = 'circle' | 'polygon';

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function isLngLat(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isNumber(value[0]) &&
    isNumber(value[1]) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}

// Is this a service area the app can draw? (The server checks it fully; a wrong answer shows no area.)
export function isServiceArea(value: unknown): value is ServiceArea {
  if (typeof value !== 'object' || value === null) return false;
  const area = value as Record<string, unknown>;
  if (area.type === 'circle') return isLngLat(area.center) && isNumber(area.radiusKm);
  if (area.type === 'Polygon') {
    const rings = area.coordinates;
    return (
      Array.isArray(rings) &&
      rings.length === 1 &&
      Array.isArray(rings[0]) &&
      rings[0].length >= 4 &&
      rings[0].every(isLngLat)
    );
  }
  return false;
}

export function serviceAreaOf(profile: { serviceArea?: unknown }): ServiceArea | null {
  return isServiceArea(profile.serviceArea) ? profile.serviceArea : null;
}

export const toCoordinates = ([longitude, latitude]: LngLat): Coordinates => ({
  latitude,
  longitude,
});
export const toLngLat = ({ latitude, longitude }: Coordinates): LngLat => [longitude, latitude];

// The editor: the mode, the centre and the radius of the circle, and the points of the polygon (open:
// the closing point is added when it is saved). Both shapes are kept while the provider switches mode.
export type AreaDraft = Readonly<{
  mode: AreaMode;
  center: Coordinates | null;
  radiusKm: number;
  points: readonly Coordinates[];
}>;

export function draftFrom(area: ServiceArea | null): AreaDraft {
  if (area?.type === 'circle') {
    return {
      mode: 'circle',
      center: toCoordinates(area.center),
      radiusKm: clampRadius(area.radiusKm),
      points: [],
    };
  }
  if (area?.type === 'Polygon') {
    return {
      mode: 'polygon',
      center: null,
      radiusKm: RADIUS_DEFAULT_KM,
      points: area.coordinates[0].slice(0, -1).map(toCoordinates),
    };
  }
  return { mode: 'circle', center: null, radiusKm: RADIUS_DEFAULT_KM, points: [] };
}

export function clampRadius(radiusKm: number): number {
  if (!Number.isFinite(radiusKm)) return RADIUS_DEFAULT_KM;
  return Math.min(RADIUS_MAX_KM, Math.max(RADIUS_MIN_KM, Math.round(radiusKm)));
}

// A tap on the map: the centre of the circle, or one more corner of the polygon (at most 50; the same
// point twice is ignored).
export function tapMap(draft: AreaDraft, point: Coordinates): AreaDraft {
  if (draft.mode === 'circle') return { ...draft, center: point };
  if (draft.points.length >= POLYGON_MAX_POINTS) return draft;
  const last = draft.points.at(-1);
  if (last && last.latitude === point.latitude && last.longitude === point.longitude) return draft;
  return { ...draft, points: [...draft.points, point] };
}

export function undoLastPoint(draft: AreaDraft): AreaDraft {
  return { ...draft, points: draft.points.slice(0, -1) };
}

// What the editor would save, or the reason it can not yet: null when the shape is not finished.
export function areaFromDraft(draft: AreaDraft): ServiceArea | null {
  if (draft.mode === 'circle') {
    if (draft.center === null) return null;
    return {
      type: 'circle',
      center: toLngLat(draft.center),
      radiusKm: clampRadius(draft.radiusKm),
    };
  }
  if (draft.points.length < POLYGON_MIN_POINTS) return null;
  const ring = draft.points.map(toLngLat);
  return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
}

// The hint under the map: what to do next.
export function editorHint(draft: AreaDraft, texts: ServiceAreaTexts): string {
  if (draft.mode === 'circle') return draft.center === null ? texts.tapCenter : texts.moveCenter;
  if (draft.points.length >= POLYGON_MAX_POINTS) return texts.maxPoints;
  if (draft.points.length < POLYGON_MIN_POINTS) {
    return texts.tapPoints(POLYGON_MIN_POINTS - draft.points.length);
  }
  return texts.polygonReady(draft.points.length);
}

// ---------- the public profile (step 3) ----------

// The centre shown to clients is rounded to 0.01° (about 1 km), so the zone never tells the exact place
// of the provider (the app already only shows the area name, not the base position).
export const PUBLIC_ROUNDING = 0.01;

const roundPublic = (value: number) =>
  Number((Math.round(value / PUBLIC_ROUNDING) * PUBLIC_ROUNDING).toFixed(2));

// The zone as a client sees it: a circle keeps its radius around a rounded centre; a polygon becomes
// its corners rounded the same way.
export function publicArea(area: ServiceArea): ServiceArea {
  if (area.type === 'circle') {
    return {
      type: 'circle',
      center: [roundPublic(area.center[0]), roundPublic(area.center[1])],
      radiusKm: area.radiusKm,
    };
  }
  return {
    type: 'Polygon',
    coordinates: [area.coordinates[0].map(([lng, lat]) => [roundPublic(lng), roundPublic(lat)])],
  };
}

// The region that shows the whole zone, with a margin.
export function regionForArea(area: ServiceArea) {
  const KM_PER_DEGREE = 111;
  if (area.type === 'circle') {
    const delta = (area.radiusKm * 2 * 1.3) / KM_PER_DEGREE;
    return {
      latitude: area.center[1],
      longitude: area.center[0],
      latitudeDelta: delta,
      longitudeDelta: delta,
    };
  }
  const ring = area.coordinates[0];
  const lats = ring.map((point) => point[1]);
  const lngs = ring.map((point) => point[0]);
  const delta = Math.max(
    0.02,
    Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs)) * 1.4,
  );
  return {
    latitude: (Math.max(...lats) + Math.min(...lats)) / 2,
    longitude: (Math.max(...lngs) + Math.min(...lngs)) / 2,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}

// ---------- errors ----------

export function saveErrorMessage(error: unknown, texts: ServiceAreaTexts): string {
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === 'OUTSIDE_TUNISIA') return texts.outsideTunisia;
  if (code === 'VALIDATION_ERROR') return texts.invalidShape;
  return errorMessage(code);
}

// ---------- texts ----------
// French, Arabic and English; they follow the language of the app. The Arabic texts should be read by
// a native speaker before release. Numbers keep Latin digits.

export type ServiceAreaTexts = Readonly<{
  title: string;
  open: string;
  openHint: string;
  intro: string;
  back: string;
  modeLabel: string;
  modeCircle: string;
  modePolygon: string;
  mapLabel: string;
  radius: string;
  km: (value: number) => string;
  increase: string;
  decrease: string;
  tapCenter: string;
  moveCenter: string;
  tapPoints: (missing: number) => string;
  polygonReady: (points: number) => string;
  maxPoints: string;
  undo: string;
  save: string;
  saving: string;
  saved: string;
  remove: string;
  removed: string;
  noArea: string;
  outsideTunisia: string;
  invalidShape: string;
  loading: string;
  errorTitle: string;
  retry: string;
  pointLabel: (n: number) => string;
  publicTitle: string;
  publicApproximate: string;
  publicMapLabel: (summary: string) => string;
  circleSummary: (radiusKm: number) => string;
  polygonSummary: string;
}>;

const fr: ServiceAreaTexts = {
  title: 'Zone d’intervention',
  open: 'Zone d’intervention',
  openHint: 'Ouvre la carte pour choisir où vous travaillez',
  intro: 'Dites où vous travaillez : un cercle autour d’un point, ou une zone que vous dessinez.',
  back: 'Retour',
  modeLabel: 'Forme de la zone',
  modeCircle: 'Cercle',
  modePolygon: 'Zone dessinée',
  mapLabel: 'Carte de la zone d’intervention',
  radius: 'Rayon',
  km: (value) => `${value} km`,
  increase: 'Plus',
  decrease: 'Moins',
  tapCenter: 'Touchez la carte pour placer le centre.',
  moveCenter: 'Touchez ailleurs pour déplacer le centre.',
  tapPoints: (missing) =>
    missing === 1
      ? 'Touchez la carte pour ajouter encore 1 point.'
      : `Touchez la carte pour ajouter encore ${missing} points.`,
  polygonReady: (points) => `${points} points. Touchez pour en ajouter.`,
  maxPoints: '50 points au maximum.',
  undo: 'Annuler le dernier point',
  save: 'Enregistrer la zone',
  saving: 'Enregistrement',
  saved: 'Zone enregistrée',
  remove: 'Supprimer la zone',
  removed: 'Zone supprimée',
  noArea: 'Pas de zone : les clients vous trouvent dans un rayon autour de votre position.',
  outsideTunisia: 'La zone doit être en Tunisie.',
  invalidShape: 'Cette zone n’est pas valide : les côtés ne doivent pas se croiser.',
  loading: 'Chargement de votre zone',
  errorTitle: 'Votre zone n’a pas pu être chargée',
  retry: 'Réessayer',
  pointLabel: (n) => `Point ${n}`,
  publicTitle: 'Zone d’intervention',
  publicApproximate: 'Zone approximative',
  publicMapLabel: (summary) => `Carte de la zone d’intervention approximative : ${summary}`,
  circleSummary: (radiusKm) => `un cercle de ${radiusKm} km`,
  polygonSummary: 'une zone dessinée',
};

const en: ServiceAreaTexts = {
  title: 'Service area',
  open: 'Service area',
  openHint: 'Opens the map to choose where you work',
  intro: 'Say where you work: a circle around a point, or an area you draw.',
  back: 'Back',
  modeLabel: 'Shape of the area',
  modeCircle: 'Circle',
  modePolygon: 'Drawn area',
  mapLabel: 'Map of the service area',
  radius: 'Radius',
  km: (value) => `${value} km`,
  increase: 'More',
  decrease: 'Less',
  tapCenter: 'Tap the map to place the centre.',
  moveCenter: 'Tap somewhere else to move the centre.',
  tapPoints: (missing) =>
    missing === 1
      ? 'Tap the map to add 1 more point.'
      : `Tap the map to add ${missing} more points.`,
  polygonReady: (points) => `${points} points. Tap to add more.`,
  maxPoints: '50 points at most.',
  undo: 'Undo the last point',
  save: 'Save the area',
  saving: 'Saving',
  saved: 'Area saved',
  remove: 'Remove the area',
  removed: 'Area removed',
  noArea: 'No area: clients find you within a radius around your position.',
  outsideTunisia: 'The area must be in Tunisia.',
  invalidShape: 'This area is not valid: the sides must not cross.',
  loading: 'Loading your area',
  errorTitle: 'Your area could not be loaded',
  retry: 'Try again',
  pointLabel: (n) => `Point ${n}`,
  publicTitle: 'Service area',
  publicApproximate: 'Approximate area',
  publicMapLabel: (summary) => `Map of the approximate service area: ${summary}`,
  circleSummary: (radiusKm) => `a ${radiusKm} km circle`,
  polygonSummary: 'a drawn area',
};

const ar: ServiceAreaTexts = {
  title: 'منطقة العمل',
  open: 'منطقة العمل',
  openHint: 'يفتح الخريطة لاختيار المكان الذي تعمل فيه',
  intro: 'حدّد أين تعمل: دائرة حول نقطة، أو منطقة ترسمها.',
  back: 'رجوع',
  modeLabel: 'شكل المنطقة',
  modeCircle: 'دائرة',
  modePolygon: 'منطقة مرسومة',
  mapLabel: 'خريطة منطقة العمل',
  radius: 'نصف القطر',
  km: (value) => `${value} كم`,
  increase: 'زيادة',
  decrease: 'نقصان',
  tapCenter: 'المس الخريطة لوضع المركز.',
  moveCenter: 'المس مكانًا آخر لتحريك المركز.',
  tapPoints: (missing) => `المس الخريطة لإضافة نقاط أخرى: ${missing}`,
  polygonReady: (points) => `عدد النقاط: ${points}. المس لإضافة المزيد.`,
  maxPoints: 'الحد الأقصى 50 نقطة.',
  undo: 'إلغاء آخر نقطة',
  save: 'حفظ المنطقة',
  saving: 'جارٍ الحفظ',
  saved: 'تم حفظ المنطقة',
  remove: 'حذف المنطقة',
  removed: 'تم حذف المنطقة',
  noArea: 'لا توجد منطقة: يجدك الحرفاء في دائرة حول موقعك.',
  outsideTunisia: 'يجب أن تكون المنطقة في تونس.',
  invalidShape: 'هذه المنطقة غير صالحة: يجب ألا تتقاطع الأضلاع.',
  loading: 'جارٍ تحميل منطقتك',
  errorTitle: 'تعذّر تحميل منطقتك',
  retry: 'إعادة المحاولة',
  pointLabel: (n) => `النقطة ${n}`,
  publicTitle: 'منطقة العمل',
  publicApproximate: 'منطقة تقريبية',
  publicMapLabel: (summary) => `خريطة منطقة العمل التقريبية: ${summary}`,
  circleSummary: (radiusKm) => `دائرة بنصف قطر ${radiusKm} كم`,
  polygonSummary: 'منطقة مرسومة',
};

const TEXTS: Readonly<Record<AppLocale, ServiceAreaTexts>> = { fr, en, ar };

export function serviceAreaTexts(locale: AppLocale = getAppLocale()): ServiceAreaTexts {
  return TEXTS[locale];
}
