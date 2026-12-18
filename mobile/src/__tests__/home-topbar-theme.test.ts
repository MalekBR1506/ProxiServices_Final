import { darkColors, home, lightColors, type Colors } from '@/lib/theme';

// The scrolled home top bar draws `colors.surface` at `home.topBar.glassOpacity`, with the text
// colour of the theme for its labels and the line colour for its hairline: it follows the theme.

function channel(hex: string, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe.each<[string, Colors]>([
  ['light', lightColors],
  ['dark', darkColors],
])('the scrolled home top bar in %s mode', (_mode, colors) => {
  it('has readable labels (AA, 4.5:1) on its glass', () => {
    expect(contrast(colors.text, colors.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('has a hairline that is not the colour of its glass', () => {
    expect(colors.line).not.toBe(colors.surface);
  });
});

describe('the scrolled home top bar', () => {
  it('is light in light mode and dark in dark mode', () => {
    expect(luminance(lightColors.surface)).toBeGreaterThan(0.5);
    expect(luminance(darkColors.surface)).toBeLessThan(0.1);
    expect(luminance(lightColors.text)).toBeLessThan(0.1);
    expect(luminance(darkColors.text)).toBeGreaterThan(0.5);
  });

  it('keeps the light look of the design: surface at 0.9 is the light glass', () => {
    expect(home.topBar.glassOpacity).toBe(0.9);
    expect(lightColors.surface).toBe('#FBF8F3');
    expect(lightColors.glass).toBe('rgba(251,248,243,0.9)');
    expect(lightColors.text).toBe('#241C17');
    expect(lightColors.line).toBe('#E1D6C6');
  });
});
