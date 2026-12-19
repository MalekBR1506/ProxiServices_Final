// Logic of the Skeleton component (components/ui/Skeleton.tsx), kept apart so Jest can test it.

export const MAX_SKELETON_ROWS = 6;

// Lowest opacity of the pulse: the blocks breathe between this and 1.
export const SKELETON_PULSE_MIN_OPACITY = 0.55;

// Number of placeholder rows of LoadingState: a whole number from 1 to 6.
export function skeletonRowCount(rows: number): number {
  if (!Number.isFinite(rows)) return 1;
  return Math.min(Math.max(Math.floor(rows), 1), MAX_SKELETON_ROWS);
}

export type SkeletonSize = number | `${number}%`;

export type SkeletonShape = Readonly<{
  width?: SkeletonSize;
  height?: number;
  radius?: number;
  // A round block (an avatar): its height is its width and its corners are fully round.
  circle?: boolean;
}>;

type Defaults = Readonly<{ height: number; radius: number; fullRadius: number }>;

// The size and corners of one block. A circle needs a width in points to stay round.
export function skeletonBlockStyle(shape: SkeletonShape, defaults: Defaults) {
  const { width = '100%', height = defaults.height, radius = defaults.radius, circle } = shape;
  if (circle && typeof width === 'number') {
    return { width, height: width, borderRadius: defaults.fullRadius };
  }
  return { width, height, borderRadius: radius };
}
