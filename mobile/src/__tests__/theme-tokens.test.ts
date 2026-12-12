import { darkColors, lightColors, type Colors } from '@/lib/theme';

// The colour tokens of docs/design/tokens.json (Metro cannot import that file, so theme.ts holds the
// values and this test holds a second copy: a change must be made, and checked, in both places).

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

// Light mode must never change by accident (dark mode work must not touch it): every value is pinned.
const LIGHT = {
  primary: '#5F6B3A',
  primaryDeep: '#2C321C',
  primaryDeep2: '#394126',
  accent: '#B5562F',
  accentText: '#9C4524',
  accentSoft: '#F4DDD1',
  onAccentSoft: '#8E3F1F',
  onPrimary: '#FFFFFF',
  onAccent: '#FFFFFF',
  background: '#F3ECE2',
  surface: '#FBF8F3',
  surfaceAlt: '#E7DCCB',
  text: '#241C17',
  textMuted: '#6F6257',
  line: '#E1D6C6',
  onDarkMuted: '#B9B79F',
  success: '#9DC26A',
  disabled: '#B7AF9F',
  error: '#B3261E',
  status: {
    good: { foreground: '#335220', background: '#DFEBD3' },
    warning: { foreground: '#7A4E0B', background: '#F6E7CC' },
    critical: { foreground: '#8C1D18', background: '#F6DEDB' },
  },
  glass: 'rgba(251,248,243,0.9)',
};

const DARK = {
  primary: '#8E9A5E',
  primaryDeep: '#1B1E13',
  primaryDeep2: '#252A1A',
  accent: '#D0714A',
  accentText: '#E08A63',
  accentSoft: '#3A2418',
  onAccentSoft: '#E08A63',
  onPrimary: '#171A10',
  onAccent: '#171A10',
  background: '#171A10',
  surface: '#22261A',
  surfaceAlt: '#2C3122',
  text: '#F1EADF',
  textMuted: '#A9A391',
  line: '#3A3F2C',
  onDarkMuted: '#B9B79F',
  success: '#9DC26A',
  disabled: '#4A4A3C',
  error: '#F28B82',
  status: {
    good: { foreground: '#9DC26A', background: '#26331A' },
    warning: { foreground: '#E8B95E', background: '#3A2F16' },
    critical: { foreground: '#F28B82', background: '#3D2120' },
  },
  glass: 'rgba(34,38,26,0.92)',
};

describe('the colour tokens', () => {
  it('light mode is exactly the design values (nothing changed by the dark mode work)', () => {
    expect(lightColors).toEqual(LIGHT);
  });

  it('dark mode is exactly the design values', () => {
    expect(darkColors).toEqual(DARK);
  });

  it('both modes have the same tokens', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
  });

  it('the dark glass is the dark surface at 92%', () => {
    const [r, g, b] = [1, 3, 5].map((start) =>
      Number.parseInt(DARK.surface.slice(start, start + 2), 16),
    );
    expect(darkColors.glass).toBe(`rgba(${r}, ${g}, ${b}, 0.92)`.replaceAll(', ', ','));
  });
});

type Pair = [label: string, foreground: (c: Colors) => string, background: (c: Colors) => string];

// Text and icon pairs that must pass AA (4.5:1) in both modes.
const TEXT_PAIRS: Pair[] = [
  ['text on background', (c) => c.text, (c) => c.background],
  ['text on surface', (c) => c.text, (c) => c.surface],
  ['text on surfaceAlt', (c) => c.text, (c) => c.surfaceAlt],
  ['textMuted on background', (c) => c.textMuted, (c) => c.background],
  ['textMuted on surface', (c) => c.textMuted, (c) => c.surface],
  ['accentText on background', (c) => c.accentText, (c) => c.background],
  ['accentText on surface', (c) => c.accentText, (c) => c.surface],
  ['onPrimary on primary', (c) => c.onPrimary, (c) => c.primary],
  ['onAccent on accent', (c) => c.onAccent, (c) => c.accent],
  ['onAccentSoft on accentSoft', (c) => c.onAccentSoft, (c) => c.accentSoft],
  ['error on background', (c) => c.error, (c) => c.background],
  ['error on surface', (c) => c.error, (c) => c.surface],
  ['primary on background', (c) => c.primary, (c) => c.background],
  ['onDarkMuted on primaryDeep', (c) => c.onDarkMuted, (c) => c.primaryDeep],
  ...(['good', 'warning', 'critical'] as const).flatMap((kind): Pair[] => [
    [
      `status ${kind} text on its pill`,
      (c) => c.status[kind].foreground,
      (c) => c.status[kind].background,
    ],
    [`status ${kind} text on background`, (c) => c.status[kind].foreground, (c) => c.background],
    [`status ${kind} text on surface`, (c) => c.status[kind].foreground, (c) => c.surface],
  ]),
];

const MODES: [string, Colors][] = [
  ['light', lightColors],
  ['dark', darkColors],
];

describe.each(MODES)('contrast, %s mode', (_mode, colors) => {
  it.each(TEXT_PAIRS)('%s passes AA (4.5:1)', (_label, foreground, background) => {
    expect(contrast(foreground(colors), background(colors))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('contrast rules that explain a choice', () => {
  it('white on the dark terracotta and olive would NOT pass, so dark labels use dark ink', () => {
    expect(contrast('#FFFFFF', darkColors.accent)).toBeLessThan(4.5);
    expect(contrast('#FFFFFF', darkColors.primary)).toBeLessThan(4.5);
    expect(darkColors.onAccent).toBe(darkColors.background);
    expect(darkColors.onPrimary).toBe(darkColors.background);
  });

  it('white on the light terracotta and olive passes (labels stay white in light mode)', () => {
    expect(contrast('#FFFFFF', lightColors.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#FFFFFF', lightColors.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('the dark glass keeps the secondary text at AA even over a white photo (92% opacity)', () => {
    const over = (base: number) =>
      [0x22, 0x26, 0x1a].map((v) => Math.round(v * 0.92 + base * 0.08));
    const hex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    const glassOverWhite = hex(over(255));
    expect(contrast(darkColors.textMuted, glassOverWhite)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkColors.accentText, glassOverWhite)).toBeGreaterThanOrEqual(4.5);
  });
});
