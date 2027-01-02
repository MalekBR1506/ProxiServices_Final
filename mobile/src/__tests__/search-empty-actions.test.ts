import { emptyActions, nextRadius, widenArea } from '@/components/search/empty-actions';
import { EMPTY_FILTERS, NEAR_CHIP_KM, RADIUS_OPTIONS } from '@/components/search/filters';

describe('nextRadius', () => {
  it('goes to the next bigger radius of the filter sheet', () => {
    expect(nextRadius(1)).toBe(3);
    expect(nextRadius(NEAR_CHIP_KM)).toBe(5);
    expect(nextRadius(5)).toBe(10);
    expect(nextRadius(10)).toBe(25);
  });

  it('has no limit after the biggest radius', () => {
    expect(nextRadius(RADIUS_OPTIONS[RADIUS_OPTIONS.length - 1])).toBeNull();
    expect(nextRadius(40)).toBeNull();
  });

  it('goes to the next option from a radius that is not one', () => {
    expect(nextRadius(4)).toBe(5);
    expect(nextRadius(0.5)).toBe(1);
  });
});

describe('widenArea', () => {
  it('widens the radius and keeps the other filters', () => {
    const filters = { ...EMPTY_FILTERS, radiusKm: 3, category: 'plumbing' };
    expect(widenArea(filters)).toEqual({ ...filters, radiusKm: 5 });
    expect(widenArea({ ...filters, radiusKm: 25 })).toEqual({ ...filters, radiusKm: null });
  });

  it('changes nothing without a radius', () => {
    const filters = { ...EMPTY_FILTERS, category: 'plumbing' };
    expect(widenArea(filters)).toBe(filters);
  });
});

describe('emptyActions', () => {
  it('shows no action without a filter (the empty result comes from the words)', () => {
    expect(emptyActions(EMPTY_FILTERS)).toEqual({ widen: false, clear: false });
  });

  it('shows "Réinitialiser les filtres" only for a filter that is not a radius', () => {
    expect(emptyActions({ ...EMPTY_FILTERS, category: 'plumbing' })).toEqual({
      widen: false,
      clear: true,
    });
    expect(emptyActions({ ...EMPTY_FILTERS, minRating: 4.8 })).toEqual({
      widen: false,
      clear: true,
    });
  });

  it('shows both actions with a radius', () => {
    expect(emptyActions({ ...EMPTY_FILTERS, radiusKm: 3 })).toEqual({ widen: true, clear: true });
  });
});
