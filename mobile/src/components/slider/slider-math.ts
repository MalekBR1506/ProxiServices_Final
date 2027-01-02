// The arithmetic of the slider (components/slider/Slider.tsx), without React, so it is tested in
// __tests__/slider-math.test.ts. A slider has one value, or two for a range (low, high). The values are
// always on a step from `min` and between `min` and `max`.

export type SliderBounds = Readonly<{ min: number; max: number; step: number }>;

// How many decimals a step has (0.5 -> 1), so 0.1 + 0.2 gives 0.3 and not 0.30000000000000004.
function decimalsOf(step: number): number {
  const text = String(step);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

// The nearest value on a step, kept between min and max.
export function snap(value: number, { min, max, step }: SliderBounds): number {
  if (!Number.isFinite(value)) return min;
  const steps = Math.round((value - min) / step);
  const snapped = Number((min + steps * step).toFixed(decimalsOf(step)));
  return Math.min(max, Math.max(min, snapped));
}

// The value under a finger at `x` (0 is the start of the track), for a track `width` wide. In a
// right-to-left layout the track starts on the right, so the values grow to the left.
export function valueAt(x: number, width: number, bounds: SliderBounds, rtl = false): number {
  if (!(width > 0)) return bounds.min;
  const ratio = Math.min(1, Math.max(0, x / width));
  return snap(bounds.min + (rtl ? 1 - ratio : ratio) * (bounds.max - bounds.min), bounds);
}

// Where a value sits on the track, from the start edge (0 .. width). The same for both directions: the
// thumb is placed from the start edge (`start` in the style), which is the right edge in Arabic.
export function offsetOf(value: number, width: number, { min, max }: SliderBounds): number {
  if (!(width > 0) || max === min) return 0;
  return ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * width;
}

// Which thumb a touch moves: the nearest one. When both are on the same value, a touch above moves
// the high one and a touch below moves the low one, so they can always be pulled apart.
export function nearestThumb(values: readonly number[], value: number): number {
  if (values.length < 2) return 0;
  const [low, high] = values;
  if (low === high) return value > high ? 1 : 0;
  return Math.abs(value - low) <= Math.abs(value - high) ? 0 : 1;
}

// The values after thumb `index` moved to `value`. In a range the low thumb can not pass the high one,
// and the other way round (they can meet).
export function moveThumb(
  values: readonly number[],
  index: number,
  value: number,
  bounds: SliderBounds,
): number[] {
  const next = snap(value, bounds);
  if (values.length < 2) return [next];
  const [low, high] = values;
  return index === 0 ? [Math.min(next, high), high] : [low, Math.max(next, low)];
}

// "Plus" / "Moins" for a screen reader: one step up or down.
export function stepThumb(
  values: readonly number[],
  index: number,
  direction: 1 | -1,
  bounds: SliderBounds,
): number[] {
  return moveThumb(values, index, (values[index] ?? bounds.min) + direction * bounds.step, bounds);
}
