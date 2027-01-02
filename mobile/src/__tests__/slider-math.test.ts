import {
  moveThumb,
  nearestThumb,
  offsetOf,
  snap,
  stepThumb,
  valueAt,
} from '@/components/slider/slider-math';

// The arithmetic of the slider shared by the service area (R15) and the search filters (R26).

const RADIUS = { min: 5, max: 50, step: 1 };
const RATING = { min: 1, max: 5, step: 0.5 };

describe('snap', () => {
  it('goes to the nearest step and stays between min and max', () => {
    expect(snap(12.4, RADIUS)).toBe(12);
    expect(snap(12.6, RADIUS)).toBe(13);
    expect(snap(2, RADIUS)).toBe(5);
    expect(snap(70, RADIUS)).toBe(50);
    expect(snap(Number.NaN, RADIUS)).toBe(5);
  });

  it('keeps half steps exact (no 4.499999)', () => {
    expect(snap(4.3, RATING)).toBe(4.5);
    expect(snap(4.2, RATING)).toBe(4);
    expect(snap(1.1 + 0.2, { min: 0, max: 2, step: 0.1 })).toBe(1.3);
  });
});

describe('valueAt and offsetOf', () => {
  it('turns a finger position into a value, and a value into a position', () => {
    expect(valueAt(0, 450, RADIUS)).toBe(5);
    expect(valueAt(450, 450, RADIUS)).toBe(50);
    expect(valueAt(225, 450, RADIUS)).toBe(28); // 27.5 rounds up
    expect(valueAt(-30, 450, RADIUS)).toBe(5);
    expect(valueAt(999, 450, RADIUS)).toBe(50);
    expect(offsetOf(50, 450, RADIUS)).toBe(450);
    expect(offsetOf(5, 450, RADIUS)).toBe(0);
    expect(offsetOf(27.5, 450, RADIUS)).toBe(225);
  });

  it('reads the track from the right in Arabic (right to left)', () => {
    expect(valueAt(0, 450, RADIUS, true)).toBe(50);
    expect(valueAt(450, 450, RADIUS, true)).toBe(5);
  });

  it('does not break before the track has a width', () => {
    expect(valueAt(10, 0, RADIUS)).toBe(5);
    expect(offsetOf(20, 0, RADIUS)).toBe(0);
  });
});

describe('two thumbs (a range)', () => {
  const PRICE = { min: 0, max: 500, step: 10 };

  it('moves the nearest thumb, and pulls apart two thumbs on the same value', () => {
    expect(nearestThumb([100, 300], 120)).toBe(0);
    expect(nearestThumb([100, 300], 280)).toBe(1);
    expect(nearestThumb([200, 200], 250)).toBe(1);
    expect(nearestThumb([200, 200], 150)).toBe(0);
    expect(nearestThumb([30], 400)).toBe(0);
  });

  it('never lets the low thumb pass the high one', () => {
    expect(moveThumb([100, 300], 0, 400, PRICE)).toEqual([300, 300]);
    expect(moveThumb([100, 300], 1, 50, PRICE)).toEqual([100, 100]);
    expect(moveThumb([100, 300], 0, 154, PRICE)).toEqual([150, 300]);
    expect(moveThumb([12], 0, 13.4, RADIUS)).toEqual([13]);
  });
});

describe('plus and minus for a screen reader', () => {
  it('moves one step, and stops at the ends', () => {
    expect(stepThumb([10], 0, 1, RADIUS)).toEqual([11]);
    expect(stepThumb([10], 0, -1, RADIUS)).toEqual([9]);
    expect(stepThumb([50], 0, 1, RADIUS)).toEqual([50]);
    expect(stepThumb([5], 0, -1, RADIUS)).toEqual([5]);
    expect(stepThumb([4.5], 0, 1, RATING)).toEqual([5]);
    expect(stepThumb([100, 110], 0, 1, { min: 0, max: 500, step: 10 })).toEqual([110, 110]);
  });
});
