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
  accentSoft: string;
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
  // Glass: floating search card and scrolled top bar. The tab bar colours are in `tabBar` below.
  glass: string;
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
};

export const darkColors: Colors = {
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
  status,
  glass: 'rgba(251,248,243,0.9)',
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

export type TabBarPalette = {
  background: string; // the bar (translucent over the blur in light mode, solid in dark mode)
  blur: boolean; // light mode blurs what is behind the bar; dark mode is a solid colour
  inactiveContent: string; // icons of the inactive tabs
  activePill: string; // the pill behind the active tab
  activeContent: string; // icon and label of the active tab
};

// Floating tab bar: metrics from the prototype CSS (docs/design/prototype/index.html, `.nav`) and
// docs/design/design-system.md, blur intensity 20 from tokens.json.
// `light` and `dark` are the colours of the bar in each mode.
// design-owner decision, synced to docs/design in M3 step 5
export const tabBar = {
  light: {
    background: 'rgba(36,28,23,0.86)',
    blur: true,
    inactiveContent: '#B9B79F',
    activePill: '#FBF8F3', // cream
    activeContent: '#241C17', // ink
  },
  dark: {
    background: '#D0714A', // solid terracotta (5.2:1 against the page and for the icons)
    blur: false,
    inactiveContent: '#171A10',
    activePill: '#171A10',
    activeContent: '#F1EADF',
  },
  bottomOffset: 24,
  padding: 6,
  gap: 4,
  radius: 34,
  itemHeight: 50,
  itemMinWidth: 50,
  itemPadding: 14,
  itemGap: 8,
  labelFontSize: 14,
  iconSize: 22,
  blurIntensity: 20,
  hideOffset: 120,
} as const satisfies { light: TabBarPalette; dark: TabBarPalette; [metric: string]: unknown };

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: Colors;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
  tabBar: typeof tabBar;
  // The tab bar colours for the current mode: tabBar.light or tabBar.dark.
  tabBarColors: TabBarPalette;
};

const lightTheme: Theme = {
  scheme: 'light',
  isDark: false,
  colors: lightColors,
  typography,
  spacing,
  radius,
  shadows,
  tabBar,
  tabBarColors: tabBar.light,
};

const darkTheme: Theme = {
  ...lightTheme,
  scheme: 'dark',
  isDark: true,
  colors: darkColors,
  tabBarColors: tabBar.dark,
};

// Picks the light or the dark theme from the phone setting (app.json: userInterfaceStyle automatic).
export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
