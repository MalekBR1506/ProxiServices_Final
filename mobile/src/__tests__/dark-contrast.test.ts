import { segmentedLabelColor, segmentedPillColor } from '@/lib/segmented';
import { darkColors, lightColors, tabBar, type Colors } from '@/lib/theme';

// Contrast of the pairs that the screens and components really put together in dark mode (M17), beyond
// the plain token pairs of theme-tokens.test.ts: the tab bar, the selected pill of the segmented control,
// text on the alternative surface, status pills on cards, and the pairs that are known to be below 4.5.
// WCAG AA: 4.5:1 for text, 3:1 for icons and borders.

function channel(hex: string, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// A colour with an opacity over a solid colour, as the screen shows it.
function over(foreground: string, background: string, opacity: number): string {
  const mixed = [1, 3, 5].map((start) => {
    const front = Number.parseInt(foreground.slice(start, start + 2), 16);
    const back = Number.parseInt(background.slice(start, start + 2), 16);
    return Math.round(front * opacity + back * (1 - opacity))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${mixed.join('')}`;
}

type Pair = [string, (colors: Colors) => string, (colors: Colors) => string];

const TEXT_ON_ALT: Pair[] = [
  ['text on line (selected pill of the segmented control)', (c) => c.text, (c) => c.line],
  ['text on surfaceAlt', (c) => c.text, (c) => c.surfaceAlt],
  ['error on surfaceAlt', (c) => c.error, (c) => c.surfaceAlt],
  ['accentText on surfaceAlt', (c) => c.accentText, (c) => c.surfaceAlt],
  ['good status text on surfaceAlt', (c) => c.status.good.foreground, (c) => c.surfaceAlt],
  ['warning status text on surfaceAlt', (c) => c.status.warning.foreground, (c) => c.surfaceAlt],
  ['critical status text on surfaceAlt', (c) => c.status.critical.foreground, (c) => c.surfaceAlt],
];

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
] as const)('text on the alternative surfaces, %s mode', (_mode, colors) => {
  it.each(TEXT_ON_ALT)('%s passes AA (4.5:1)', (_label, foreground, background) => {
    expect(contrast(foreground(colors), background(colors))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('dark mode, other pairs', () => {
  it('has a readable link colour (primary) on the cards and the page', () => {
    expect(contrast(darkColors.primary, darkColors.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkColors.primary, darkColors.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('has a tab bar whose icons and labels pass AA', () => {
    const { background, inactiveContent, activePill, activeContent } = tabBar.dark;
    expect(contrast(inactiveContent, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(activeContent, activePill)).toBeGreaterThanOrEqual(4.5);
    // The active pill must stand out of the bar (non-text, 3:1).
    expect(contrast(activePill, background)).toBeGreaterThanOrEqual(3);
  });

  it('has a light-mode tab bar that passes AA over the page and over a dark photo', () => {
    const solid = (page: string) => over('#241C17', page, 0.86);
    expect(
      contrast(tabBar.light.inactiveContent, solid(lightColors.background)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tabBar.light.inactiveContent, solid('#000000'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tabBar.light.activeContent, tabBar.light.activePill)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('keeps the secondary text above 4.5:1 on the page and the cards', () => {
    expect(contrast(darkColors.textMuted, darkColors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkColors.textMuted, darkColors.surface)).toBeGreaterThanOrEqual(4.5);
    // textMuted on `line` is below 4.5: no screen may put text of that colour on a line-coloured fill.
    expect(contrast(darkColors.textMuted, darkColors.line)).toBeLessThan(4.5);
  });
});

describe('pairs that are known to be below 4.5:1 (documented, not hidden)', () => {
  it('the filled button that is disabled: text is exempt from AA but still readable (3:1)', () => {
    // Button.tsx: textMuted on `disabled` in dark mode, white on `disabled` in light mode (the design).
    expect(contrast(darkColors.textMuted, darkColors.disabled)).toBeGreaterThanOrEqual(3);
    expect(contrast(darkColors.textMuted, darkColors.disabled)).toBeLessThan(4.5);
  });

  it('textMuted on surfaceAlt is forbidden by the design in light mode (4.35:1)', () => {
    expect(contrast(lightColors.textMuted, lightColors.surfaceAlt)).toBeLessThan(4.5);
  });
});

describe.each([
  ['light', lightColors, false],
  ['dark', darkColors, true],
] as const)('the SegmentedControl, %s mode', (_mode, colors, isDark) => {
  const track = colors.surfaceAlt;
  const pill = segmentedPillColor(colors, isDark);
  const unselected = segmentedLabelColor(colors, isDark, false);
  const selected = segmentedLabelColor(colors, isDark, true);

  it('has a label that is not selected with AA contrast on the track', () => {
    expect(contrast(unselected, track)).toBeGreaterThanOrEqual(4.5);
  });

  it('has a selected label with AA contrast on the pill', () => {
    expect(contrast(selected, pill)).toBeGreaterThanOrEqual(4.5);
  });

  it('shows the selected option differently: another ink and a pill that stands out of the track', () => {
    expect(selected).not.toBe(unselected);
    expect(contrast(selected, track)).toBeGreaterThan(contrast(unselected, track));
    expect(pill).not.toBe(track);
    expect(contrast(pill, track)).toBeGreaterThan(1.05);
  });

  it('uses tokens of the theme only', () => {
    const tokens = Object.values(colors).filter((value) => typeof value === 'string');
    for (const colour of [pill, unselected, selected]) expect(tokens).toContain(colour);
  });
});
