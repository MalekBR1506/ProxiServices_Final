import {
  MAX_SKELETON_ROWS,
  SKELETON_PULSE_MIN_OPACITY,
  skeletonBlockStyle,
  skeletonRowCount,
} from '@/lib/skeleton';

describe('skeletonRowCount', () => {
  it('keeps a whole number of rows between 1 and 6', () => {
    expect(skeletonRowCount(3)).toBe(3);
    expect(skeletonRowCount(2.7)).toBe(2);
    expect(skeletonRowCount(0)).toBe(1);
    expect(skeletonRowCount(-4)).toBe(1);
    expect(skeletonRowCount(40)).toBe(MAX_SKELETON_ROWS);
  });

  it('shows one row for a value that is not a number', () => {
    expect(skeletonRowCount(Number.NaN)).toBe(1);
    expect(skeletonRowCount(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe('skeletonBlockStyle', () => {
  const defaults = { height: 16, radius: 12, fullRadius: 9999 };

  it('is a full-width line with the default height and corners', () => {
    expect(skeletonBlockStyle({}, defaults)).toEqual({
      width: '100%',
      height: 16,
      borderRadius: 12,
    });
  });

  it('keeps the size and corners it is given', () => {
    expect(skeletonBlockStyle({ width: '60%', height: 34, radius: 4 }, defaults)).toEqual({
      width: '60%',
      height: 34,
      borderRadius: 4,
    });
  });

  it('makes a circle as high as it is wide, with round corners', () => {
    expect(skeletonBlockStyle({ circle: true, width: 56, height: 10 }, defaults)).toEqual({
      width: 56,
      height: 56,
      borderRadius: 9999,
    });
  });

  it('stays a plain block when a circle has a width in percent', () => {
    expect(skeletonBlockStyle({ circle: true, width: '50%' }, defaults)).toEqual({
      width: '50%',
      height: 16,
      borderRadius: 12,
    });
  });
});

describe('skeleton pulse', () => {
  it('stays visible at its lowest point', () => {
    expect(SKELETON_PULSE_MIN_OPACITY).toBeGreaterThan(0.4);
    expect(SKELETON_PULSE_MIN_OPACITY).toBeLessThan(1);
  });
});
