import {
  barBoxes,
  barPath,
  columnAt,
  plotOffset,
  gridValues,
  labelledIndexes,
  niceMax,
  trend,
} from '@/components/charts/bars';

// The maths of the weekly bar chart of the admin overview.

describe('niceMax', () => {
  it('rounds the top of the axis up, and never gives 0', () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(3)).toBe(4);
    expect(niceMax(7)).toBe(8);
    expect(niceMax(13)).toBe(15);
    expect(niceMax(63)).toBe(80);
    expect(niceMax(240)).toBe(250);
  });

  it('is always at least the highest value', () => {
    for (const value of [1, 9, 11, 19, 21, 99, 101, 999, 1234]) {
      expect(niceMax(value)).toBeGreaterThanOrEqual(value);
    }
  });
});

describe('grid and labels', () => {
  it('draws the baseline, the middle and the top', () => {
    expect(gridValues(80)).toEqual([0, 40, 80]);
  });

  it('labels every other week from the last one, and every week when there are few', () => {
    expect(labelledIndexes(8)).toEqual([1, 3, 5, 7]);
    expect(labelledIndexes(7)).toEqual([0, 2, 4, 6]);
    expect(labelledIndexes(3)).toEqual([0, 1, 2]);
    expect(labelledIndexes(0)).toEqual([]);
  });
});

describe('barBoxes', () => {
  it('gives one bar per value, from the baseline, with a gap between bars', () => {
    const boxes = barBoxes([0, 5, 10], 300, 100, 10);
    expect(boxes.map((box) => box.height)).toEqual([0, 50, 100]);
    expect(boxes.map((box) => box.y)).toEqual([100, 50, 0]);
    expect(boxes[1].x - (boxes[0].x + boxes[0].width)).toBeGreaterThanOrEqual(10);
  });

  it('gives nothing before the width is known', () => {
    expect(barBoxes([1, 2], 0, 100, 4)).toEqual([]);
  });
});

describe('barPath', () => {
  it('rounds the top and keeps the baseline square; an empty bar has no path', () => {
    const path = barPath({ x: 0, y: 10, width: 20, height: 50 });
    expect(path.startsWith('M0,60 V14 Q0,10 4,10')).toBe(true);
    expect(path.endsWith('V60 Z')).toBe(true);
    expect(barPath({ x: 0, y: 60, width: 20, height: 0 })).toBe('');
  });
});

describe('trend', () => {
  it('compares the last week with the first one', () => {
    expect(trend([2, 5, 9])).toBe('up');
    expect(trend([9, 5, 2])).toBe('down');
    expect(trend([3, 8, 3])).toBe('flat');
    expect(trend([3])).toBe('flat');
  });
});

describe('columnAt', () => {
  it('picks the column under the tap: 8 columns of 35 pt', () => {
    expect(columnAt(0, 35, 8)).toBe(0);
    expect(columnAt(34.9, 35, 8)).toBe(0);
    expect(columnAt(35, 35, 8)).toBe(1);
    expect(columnAt(279, 35, 8)).toBe(7);
  });

  it('keeps a tap outside the columns on the first or the last one', () => {
    expect(columnAt(-10, 35, 8)).toBe(0);
    expect(columnAt(400, 35, 8)).toBe(7);
  });

  it('answers null when there is no column', () => {
    expect(columnAt(10, 35, 0)).toBeNull();
    expect(columnAt(10, 0, 8)).toBeNull();
  });
});

describe('plotOffset', () => {
  it('measures from the axis on the left, left to right', () => {
    expect(plotOffset(40, 300, 32, false)).toBe(8);
  });

  it('measures from the axis on the right when the chart is mirrored', () => {
    // A tap 40 pt from the left of a 300 pt chart is 260 pt from the right, 228 pt after the axis.
    expect(plotOffset(40, 300, 32, true)).toBe(228);
    // The first column is now on the right.
    expect(columnAt(plotOffset(290, 300, 32, true), 35, 8)).toBe(0);
    expect(columnAt(plotOffset(40, 300, 32, true), 35, 8)).toBe(6);
  });
});
