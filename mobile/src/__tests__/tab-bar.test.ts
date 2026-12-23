import {
  expectedTabBarHeight,
  tabBarBottom,
  tabBarClearance,
  type TabBarMetrics,
} from '@/lib/tab-bar';

const metrics: TabBarMetrics = { bottomOffset: 24, itemHeight: 50, padding: 6 };

describe('expectedTabBarHeight', () => {
  it('is one item and the padding above and below it', () => {
    expect(expectedTabBarHeight(metrics)).toBe(62);
  });
});

describe('tabBarBottom', () => {
  it('keeps at least the offset of the design', () => {
    expect(tabBarBottom(0, 24)).toBe(24);
    expect(tabBarBottom(10, 24)).toBe(24);
  });

  it('follows a bigger safe area (home indicator)', () => {
    expect(tabBarBottom(34, 24)).toBe(34);
  });
});

describe('tabBarClearance', () => {
  it('uses the measured height of the bar, the position of the bar and the gap', () => {
    expect(tabBarClearance({ measuredHeight: 70, insetBottom: 34, metrics, gap: 16 })).toBe(
      34 + 70 + 16,
    );
  });

  it('is bigger when the real bar is taller than the theme says', () => {
    const expected = tabBarClearance({ measuredHeight: null, insetBottom: 0, metrics, gap: 16 });
    const real = tabBarClearance({ measuredHeight: 80, insetBottom: 0, metrics, gap: 16 });
    expect(real - expected).toBe(80 - 62);
  });

  it('falls back to the expected height before the bar is measured', () => {
    expect(tabBarClearance({ measuredHeight: null, insetBottom: 0, metrics, gap: 16 })).toBe(
      24 + 62 + 16,
    );
  });

  it('ignores an empty or invalid measure', () => {
    const fallback = 24 + 62 + 16;
    for (const measuredHeight of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(tabBarClearance({ measuredHeight, insetBottom: 0, metrics, gap: 16 })).toBe(fallback);
    }
  });
});
