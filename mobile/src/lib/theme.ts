import { useColorScheme } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';

// Atelier (Terre & Olive) theme tokens. The values come from docs/design/tokens.json:
// do not change them here without changing docs/design/ (README.md, design-system.md, tokens.json).
// Metro cannot import a file outside mobile/, so the values are copied here as typed constants.

export type Colors = {
  primary: string;
  primaryDeep: string;
  primaryDeep2: string;
  accent: string;
  accentText: string;
  // pending sync with docs/design/tokens.json (M3 step 4)
  accentSoft: string;
  // pending sync with docs/design/tokens.json (M3 step 4)
  onAccentSoft: string;
  onPrimary: string;
  onAccent: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  line: string;
  onDarkMuted: string;
  success: string;
  disabled: string;
  status: {
    good: { foreground: string; background: string };
    warning: { foreground: string; background: string };
    critical: { foreground: string; background: string };
  };
  // Overlays: glass = floating search card and scrolled top bar, tabBar = floating dark pill.
  glass: string;
  tabBar: string;
};

// The design gives one set of status colours (light pills); they are used in both modes.
const status: Colors['status'] = {
  good: { foreground: '#335220', background: '#DFEBD3' },
  warning: { foreground: '#7A4E0B', background: '#F6E7CC' },
  critical: { foreground: '#8C1D18', background: '#F6DEDB' },
};

export const lightColors: Colors = {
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
  status,
  glass: 'rgba(251,248,243,0.9)',
  tabBar: 'rgba(36,28,23,0.86)',
};

export const darkColors: Colors = {
  primary: '#8E9A5E',
  primaryDeep: '#1B1E13',
  primaryDeep2: '#252A1A',
  accent: '#D0714A',
  accentText: '#D0714A',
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
  status,
  glass: 'rgba(251,248,243,0.9)',
  tabBar: 'rgba(36,28,23,0.86)',
};

// Font family names exported by @expo-google-fonts/bricolage-grotesque and @expo-google-fonts/manrope.
export const fontFamilies = {
  bricolage400: 'BricolageGrotesque_400Regular',
  bricolage600: 'BricolageGrotesque_600SemiBold',
  bricolage800: 'BricolageGrotesque_800ExtraBold',
  manrope500: 'Manrope_500Medium',
  manrope600: 'Manrope_600SemiBold',
  manrope700: 'Manrope_700Bold',
  manrope800: 'Manrope_800ExtraBold',
} as const;

export type TextVariant = Pick<
  TextStyle,
  'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing' | 'textTransform'
>;

// Where the design gives no line height or letter spacing, none is set.
export const typography = {
  display: {
    fontFamily: fontFamilies.bricolage800,
    fontSize: 44,
    lineHeight: 42,
    letterSpacing: -1.1,
  },
  title: {
    fontFamily: fontFamilies.bricolage800,
    fontSize: 30,
    lineHeight: 31,
    letterSpacing: -0.6,
  },
  heading: {
    fontFamily: fontFamilies.bricolage600,
    fontSize: 21,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  quote: { fontFamily: fontFamilies.bricolage400, fontSize: 18, lineHeight: 27, letterSpacing: 0 },
  number: { fontFamily: fontFamilies.bricolage800, fontSize: 26, letterSpacing: 0 },
  body: { fontFamily: fontFamilies.manrope500, fontSize: 15, lineHeight: 23, letterSpacing: 0 },
  bodyStrong: {
    fontFamily: fontFamilies.manrope700,
    fontSize: 15,
    lineHeight: 23,
    letterSpacing: 0,
  },
  button: { fontFamily: fontFamilies.manrope800, fontSize: 16 },
  small: { fontFamily: fontFamilies.manrope600, fontSize: 13, lineHeight: 19, letterSpacing: 0 },
  // 12 by default, 11 where space is tight (fontSizeCompact).
  tiny: { fontFamily: fontFamilies.manrope700, fontSize: 12 },
  // The logo only: spaced capitals. No all-caps labels anywhere else.
  logo: {
    fontFamily: fontFamilies.bricolage600,
    fontSize: 14,
    letterSpacing: 4,
    textTransform: 'uppercase',
  },
} as const satisfies Record<string, TextVariant>;

export const fontSizeCompact = { tiny: 11 } as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  page: 22, // page side padding
  xl: 28,
  xxl: 34,
  xxxl: 40,
} as const;

export const radius = {
  thumbnail: 12,
  slot: 14,
  input: 16,
  icon: 16,
  dayChip: 18,
  categoryCard: 20,
  quote: 22,
  editorialCard: 26,
  sheetTop: 28,
  full: 9999,
} as const;

// The design shadows are CSS box-shadows (x y blur spread colour) and React Native has no negative
// spread. `css` keeps the design value; the other fields are an approximation (radius = blur / 2,
// lower opacity to make up for the spread). Compare with docs/design/screens when you use them.
export type Shadow = Pick<
  ViewStyle,
  'shadowColor' | 'shadowOffset' | 'shadowOpacity' | 'shadowRadius' | 'elevation'
> & { css: string };

export const shadows: Record<'floatingSearch' | 'tabBar', Shadow> = {
  floatingSearch: {
    css: '0 20px 40px -24px rgba(0,0,0,.6)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 12,
  },
  tabBar: {
    css: '0 18px 34px -16px rgba(0,0,0,.7)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.35,
    shadowRadius: 17,
    elevation: 14,
  },
};

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: Colors;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
};

const lightTheme: Theme = {
  scheme: 'light',
  isDark: false,
  colors: lightColors,
  typography,
  spacing,
  radius,
  shadows,
};

const darkTheme: Theme = { ...lightTheme, scheme: 'dark', isDark: true, colors: darkColors };

// Picks the light or the dark theme from the phone setting (app.json: userInterfaceStyle automatic).
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
