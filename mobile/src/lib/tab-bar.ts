// How much room a screen leaves at the bottom so its last content is not hidden behind the floating tab
// bar. Pure arithmetic, so it is tested without a phone (__tests__/tab-bar.test.ts).
//
// The bar is drawn `bottom` points above the screen edge: the bottom safe area (home indicator, gesture
// bar), but at least `bottomOffset`. Its height is MEASURED by FloatingTabBar (onLayout), because the
// metrics of the theme are only what we expect: until the first measure, the expected height is used.

export type TabBarMetrics = {
  bottomOffset: number;
  itemHeight: number;
  padding: number;
};

// What the theme says the bar measures: one item and the padding above and below it.
export function expectedTabBarHeight(metrics: TabBarMetrics): number {
  return metrics.itemHeight + metrics.padding * 2;
}

// The distance between the bottom of the screen and the bottom of the bar.
export function tabBarBottom(insetBottom: number, bottomOffset: number): number {
  return Math.max(insetBottom, bottomOffset);
}

// `measuredHeight` is null before the bar has been laid out (and outside the tabs), or 0 for an empty
// layout: both use the expected height. `gap` is the air kept between the last content and the bar.
export function tabBarClearance({
  measuredHeight,
  insetBottom,
  metrics,
  gap,
}: {
  measuredHeight: number | null;
  insetBottom: number;
  metrics: TabBarMetrics;
  gap: number;
}): number {
  const height =
    measuredHeight !== null && Number.isFinite(measuredHeight) && measuredHeight > 0
      ? measuredHeight
      : expectedTabBarHeight(metrics);
  return tabBarBottom(insetBottom, metrics.bottomOffset) + height + gap;
}
