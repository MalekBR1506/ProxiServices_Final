// The pure maths of the vertical bar chart (components/charts/WeeklyBars.tsx), tested in
// __tests__/charts-bars.test.ts. No React and no text here.

// A round top for the axis: 0 to 4 -> 4, 7 -> 8, 13 -> 15, 63 -> 80, 240 -> 250. Never 0, so an empty
// chart still has an axis.
export function niceMax(value: number): number {
  if (!(value > 0)) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 1.5, 2, 2.5, 4, 5, 8, 10]) {
    const top = step * power;
    if (top >= value) return Math.max(4, Math.ceil(top));
  }
  return Math.ceil(10 * power);
}

// The values of the 3 grid lines: the baseline, the middle and the top. Whole numbers only.
export function gridValues(top: number): number[] {
  return [0, Math.round(top / 2), top];
}

// Which x labels to write: every other one when there are more than 4 bars, and always the last one.
export function labelledIndexes(count: number): number[] {
  if (count <= 4) return Array.from({ length: count }, (_unused, index) => index);
  const shown: number[] = [];
  for (let index = count - 1; index >= 0; index -= 2) shown.unshift(index);
  return shown;
}

export type BarBox = { x: number; y: number; width: number; height: number };

// The rectangles of `values` in a plot `width` x `height`: one column per value, the bar in the middle
// of its column with a gap of at least `gap` between bars. A value of 0 has a height of 0.
export function barBoxes(
  values: readonly number[],
  width: number,
  height: number,
  top: number,
  gap = 10,
): BarBox[] {
  if (values.length === 0 || width <= 0 || height <= 0) return [];
  const column = width / values.length;
  const barWidth = Math.max(4, Math.min(28, column - gap));
  return values.map((value, index) => {
    const barHeight = top > 0 ? (Math.max(0, value) / top) * height : 0;
    return {
      x: index * column + (column - barWidth) / 2,
      y: height - barHeight,
      width: barWidth,
      height: barHeight,
    };
  });
}

// The SVG path of a bar with its data end rounded (radius 4) and square at the baseline.
export function barPath({ x, y, width, height }: BarBox, radius = 4): string {
  if (height <= 0) return '';
  const r = Math.min(radius, width / 2, height);
  const bottom = y + height;
  return [
    `M${x},${bottom}`,
    `V${y + r}`,
    `Q${x},${y} ${x + r},${y}`,
    `H${x + width - r}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `V${bottom}`,
    'Z',
  ].join(' ');
}

// The trend for the spoken summary: the last week compared with the first one.
export function trend(values: readonly number[]): 'up' | 'down' | 'flat' {
  if (values.length < 2) return 'flat';
  const first = values[0];
  const last = values[values.length - 1];
  if (last > first) return 'up';
  if (last < first) return 'down';
  return 'flat';
}

// The column under a tap at `x` (from the left edge of the plot), for one tap area over the whole plot:
// each column of `count` is `column` wide. A tap left of the first column picks the first one, right of
// the last the last one. null when there is no column.
export function columnAt(x: number, column: number, count: number): number | null {
  if (count <= 0 || column <= 0) return null;
  return Math.min(count - 1, Math.max(0, Math.floor(x / column)));
}

// Where a tap falls in the plot, from the start of the first column. `locationX` is measured from the
// physical left of the chart; in right to left the chart is mirrored (axis on the right, first week on
// the right), so the distance is measured from the right.
export function plotOffset(
  locationX: number,
  width: number,
  axisWidth: number,
  rtl: boolean,
): number {
  return (rtl ? width - locationX : locationX) - axisWidth;
}
