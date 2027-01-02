import {
  areaFromDraft,
  draftFrom,
  editorHint,
  isServiceArea,
  POLYGON_MAX_POINTS,
  publicArea,
  regionForArea,
  saveErrorMessage,
  serviceAreaOf,
  serviceAreaTexts,
  tapMap,
  undoLastPoint,
  type AreaDraft,
  type ServiceArea,
} from '@/components/provider/service-area';
import { ApiError } from '@/lib/api';

// "Zone d'intervention" (R15): the editor of the service area, what it saves, and the texts.

const CIRCLE: ServiceArea = { type: 'circle', center: [10.18, 36.8], radiusKm: 12 };
const SQUARE: ServiceArea = {
  type: 'Polygon',
  coordinates: [
    [
      [10.1, 36.75],
      [10.3, 36.75],
      [10.3, 36.9],
      [10.1, 36.9],
      [10.1, 36.75],
    ],
  ],
};
const fr = serviceAreaTexts('fr');
const at = (latitude: number, longitude: number) => ({ latitude, longitude });

describe('reading the area of the profile', () => {
  it('accepts a circle and a polygon, and nothing else', () => {
    expect(isServiceArea(CIRCLE)).toBe(true);
    expect(isServiceArea(SQUARE)).toBe(true);
    expect(isServiceArea(null)).toBe(false);
    expect(isServiceArea({ type: 'circle', center: [10], radiusKm: 12 })).toBe(false);
    expect(isServiceArea({ type: 'circle', center: [10, 36], radiusKm: '12' })).toBe(false);
    expect(isServiceArea({ type: 'Polygon', coordinates: [[[10, 36]]] })).toBe(false);
    expect(isServiceArea({ type: 'square' })).toBe(false);
  });

  it('gives no area for a profile of an older server', () => {
    expect(serviceAreaOf({})).toBeNull();
    expect(serviceAreaOf({ serviceArea: CIRCLE })).toEqual(CIRCLE);
  });
});

describe('the circle', () => {
  it('starts without a centre and a radius of 10 km', () => {
    expect(draftFrom(null)).toEqual({ mode: 'circle', center: null, radiusKm: 10, points: [] });
    expect(areaFromDraft(draftFrom(null))).toBeNull();
  });

  it('puts the centre where the map is tapped, and saves [longitude, latitude]', () => {
    const draft = tapMap(draftFrom(null), at(36.8, 10.18));
    expect(areaFromDraft({ ...draft, radiusKm: 25 })).toEqual({
      type: 'circle',
      center: [10.18, 36.8],
      radiusKm: 25,
    });
  });

  it('keeps the radius between 5 and 50 km, in whole km', () => {
    const draft = tapMap(draftFrom(null), at(36.8, 10.18));
    expect(areaFromDraft({ ...draft, radiusKm: 2 })).toMatchObject({ radiusKm: 5 });
    expect(areaFromDraft({ ...draft, radiusKm: 80 })).toMatchObject({ radiusKm: 50 });
    expect(areaFromDraft({ ...draft, radiusKm: 12.4 })).toMatchObject({ radiusKm: 12 });
  });

  it('opens a saved circle as it was', () => {
    expect(draftFrom(CIRCLE)).toEqual({
      mode: 'circle',
      center: at(36.8, 10.18),
      radiusKm: 12,
      points: [],
    });
  });
});

describe('the drawn zone (polygon)', () => {
  const polygonDraft: AreaDraft = { ...draftFrom(null), mode: 'polygon' };

  it('adds a point at each tap, and is saved only from 3 points, closed', () => {
    let draft = tapMap(polygonDraft, at(36.75, 10.1));
    draft = tapMap(draft, at(36.75, 10.3));
    expect(areaFromDraft(draft)).toBeNull();
    draft = tapMap(draft, at(36.9, 10.3));
    expect(areaFromDraft(draft)).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [10.1, 36.75],
          [10.3, 36.75],
          [10.3, 36.9],
          [10.1, 36.75],
        ],
      ],
    });
  });

  it('undoes the last point', () => {
    const draft = tapMap(tapMap(polygonDraft, at(36.75, 10.1)), at(36.75, 10.3));
    expect(undoLastPoint(draft).points).toEqual([at(36.75, 10.1)]);
    expect(undoLastPoint(undoLastPoint(undoLastPoint(draft))).points).toEqual([]);
  });

  it('ignores the same point twice in a row, and stops at 50 points', () => {
    const once = tapMap(polygonDraft, at(36.75, 10.1));
    expect(tapMap(once, at(36.75, 10.1)).points).toHaveLength(1);
    let full = polygonDraft;
    for (let i = 0; i < POLYGON_MAX_POINTS + 5; i += 1) full = tapMap(full, at(36 + i / 100, 10));
    expect(full.points).toHaveLength(POLYGON_MAX_POINTS);
    expect(editorHint(full, fr)).toBe('50 points au maximum.');
  });

  it('opens a saved polygon without its closing point', () => {
    expect(draftFrom(SQUARE).points).toEqual([
      at(36.75, 10.1),
      at(36.75, 10.3),
      at(36.9, 10.3),
      at(36.9, 10.1),
    ]);
    expect(areaFromDraft(draftFrom(SQUARE))).toEqual(SQUARE);
  });

  it('keeps both shapes when the mode changes', () => {
    const circle = tapMap(draftFrom(null), at(36.8, 10.18));
    const polygon = tapMap({ ...circle, mode: 'polygon' }, at(36.75, 10.1));
    expect({ ...polygon, mode: 'circle' as const }.center).toEqual(at(36.8, 10.18));
    expect(polygon.points).toEqual([at(36.75, 10.1)]);
  });
});

describe('the hint under the map', () => {
  it('says what to do next', () => {
    expect(editorHint(draftFrom(null), fr)).toBe('Touchez la carte pour placer le centre.');
    expect(editorHint(draftFrom(CIRCLE), fr)).toBe('Touchez ailleurs pour déplacer le centre.');
    const polygon: AreaDraft = { ...draftFrom(null), mode: 'polygon' };
    expect(editorHint(polygon, fr)).toBe('Touchez la carte pour ajouter encore 3 points.');
    expect(editorHint(tapMap(tapMap(polygon, at(1, 1)), at(1, 2)), fr)).toBe(
      'Touchez la carte pour ajouter encore 1 point.',
    );
    expect(editorHint(draftFrom(SQUARE), fr)).toBe('4 points. Touchez pour en ajouter.');
  });
});

describe('the public profile: an approximate zone', () => {
  it('rounds the centre of a circle to 0.01°, about 1 km, and keeps the radius', () => {
    expect(publicArea({ type: 'circle', center: [10.18457, 36.80123], radiusKm: 12 })).toEqual({
      type: 'circle',
      center: [10.18, 36.8],
      radiusKm: 12,
    });
  });

  it('rounds every corner of a polygon the same way', () => {
    const shown = publicArea({
      type: 'Polygon',
      coordinates: [
        [
          [10.1234, 36.7561],
          [10.3, 36.75],
          [10.3, 36.9],
          [10.1234, 36.7561],
        ],
      ],
    });
    expect(shown).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [10.12, 36.76],
          [10.3, 36.75],
          [10.3, 36.9],
          [10.12, 36.76],
        ],
      ],
    });
  });

  it('shows the whole zone on the map', () => {
    const circle = regionForArea(CIRCLE);
    expect(circle.latitude).toBe(36.8);
    expect(circle.latitudeDelta).toBeGreaterThan((2 * 12) / 111);
    const square = regionForArea(SQUARE);
    expect(square.latitude).toBeCloseTo(36.825);
    expect(square.longitudeDelta).toBeGreaterThan(0.2);
  });
});

describe('errors and texts', () => {
  it('explains a zone outside Tunisia and a shape the server refused', () => {
    const outside = new ApiError({ status: 400, code: 'OUTSIDE_TUNISIA', message: 'x' });
    const invalid = new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'x' });
    expect(saveErrorMessage(outside, fr)).toBe('La zone doit être en Tunisie.');
    expect(saveErrorMessage(invalid, fr)).toBe(fr.invalidShape);
  });

  it('has the same texts in French, Arabic and English, with Arabic letters in Arabic', () => {
    const keys = Object.keys(fr).sort();
    for (const locale of ['en', 'ar'] as const) {
      expect(Object.keys(serviceAreaTexts(locale)).sort()).toEqual(keys);
    }
    for (const value of Object.values(serviceAreaTexts('ar'))) {
      if (typeof value === 'string') expect(value).toMatch(/[\u0600-\u06FF]/);
    }
    expect(serviceAreaTexts('ar').km(12)).toBe('12 كم');
  });
});
