import type { Colors } from '@/lib/theme';

// The colours of the SegmentedControl, in one place so a test can check their contrast
// (__tests__/dark-contrast.test.ts). The track is `surfaceAlt`; the selected pill is cream (`surface`) in light
// mode and `line` in dark mode.
//
// The label of an option that is not selected cannot be `textMuted` in light mode: on `surfaceAlt` it is
// 4.35:1, under AA. Light mode uses the deep olive `primaryDeep2` (7.9:1 on the track); the selected label
// stays the ink `text` on the pill, so the selected option still differs by its pill, its darker ink and
// the olive tone of the others. Dark mode keeps `textMuted` (5.3:1 on the track).
export function segmentedPillColor(colors: Colors, isDark: boolean): string {
  return isDark ? colors.line : colors.surface;
}

export function segmentedLabelColor(colors: Colors, isDark: boolean, selected: boolean): string {
  if (selected) return colors.text;
  return isDark ? colors.textMuted : colors.primaryDeep2;
}
