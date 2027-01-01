import { darkColors, lightColors, strengthColor, type Colors } from '@/lib/theme';

// The password strength bar and its label take a status colour by level (weak red, medium orange,
// good green). The label is text on the page background, so it must be readable (AA, 4.5:1) in both
// modes: it is the status text colour, which has a light and a dark value.

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const LEVELS = [1, 2, 3, 4] as const;
const MODES: [string, Colors][] = [
  ['light', lightColors],
  ['dark', darkColors],
];

describe('strengthColor', () => {
  it('uses the status colours: critical, warning, then good for the two best levels', () => {
    expect(strengthColor(1, lightColors)).toBe(lightColors.status.critical.foreground);
    expect(strengthColor(2, lightColors)).toBe(lightColors.status.warning.foreground);
    expect(strengthColor(3, lightColors)).toBe(lightColors.status.good.foreground);
    expect(strengthColor(4, lightColors)).toBe(lightColors.status.good.foreground);
  });

  it('uses the dark status text colours in dark mode', () => {
    expect(strengthColor(1, darkColors)).toBe(darkColors.status.critical.foreground);
    expect(strengthColor(2, darkColors)).toBe(darkColors.status.warning.foreground);
    expect(strengthColor(3, darkColors)).toBe(darkColors.status.good.foreground);
    expect(strengthColor(4, darkColors)).toBe(darkColors.status.good.foreground);
  });

  it.each(MODES)(
    'gives three different colours for weak, medium and good (%s)',
    (_mode, colors) => {
      const tones = [1, 2, 3].map((level) => strengthColor(level as 1 | 2 | 3, colors));
      expect(new Set(tones).size).toBe(3);
    },
  );

  it.each(MODES)(
    'keeps the label readable on the background and on a card (%s)',
    (_mode, colors) => {
      for (const level of LEVELS) {
        const tone = strengthColor(level, colors);
        expect(contrast(tone, colors.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tone, colors.surface)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(MODES)('keeps the bar visible against its empty segments (%s)', (_mode, colors) => {
    for (const level of LEVELS) {
      expect(contrast(strengthColor(level, colors), colors.line)).toBeGreaterThanOrEqual(3);
    }
  });
});
