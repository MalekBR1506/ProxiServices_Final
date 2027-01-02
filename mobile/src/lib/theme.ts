import { useColorScheme } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';
import { useAppLocale } from './locale';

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
  // Field errors: text, alert icon and the 1.5 px error border all use this colour.
  // design-owner decision, synced to docs/design in M3 step 5
  error: string;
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
  error: '#B3261E',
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
  error: '#F28B82',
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
  // Chart axis values and labels only (charts/WeeklyBars.tsx).
  micro: { fontFamily: fontFamilies.manrope600, fontSize: 10, letterSpacing: 0 },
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
  // The count on a tab icon (unread notifications): its height, and how far it sticks out of the icon.
  badgeSize: 16,
  badgeFontSize: 11,
  badgeOffsetTop: -8,
  badgeOffsetEnd: -10,
  blurIntensity: 20,
  hideOffset: 120,
} as const satisfies { light: TabBarPalette; dark: TabBarPalette; [metric: string]: unknown };

// Smallest size a touchable may have (project minimum is 44 pt).
export const minTouchTarget = 48;

// Button metrics, from the prototype CSS (`.cta`, `.btn2`, `.arr`) and docs/design/design-system.md.
export const button = {
  height: 58,
  smallHeight: 46,
  paddingHorizontal: 24,
  gap: 10,
  pressScale: 0.97,
  // The arrow circle of the buttons with an arrow.
  arrowSize: 34,
  arrowIconSize: 18,
  arrowPaddingStart: 26,
  arrowPaddingEnd: 12,
  // The loading state shrinks the button to a circle of this size.
  loadingSize: 58,
  spinnerSize: 'small',
  smallFontSize: 14,
} as const;

// Text field metrics, from the prototype CSS (`.fld`, `.inp`, `.ferr`, `.str`).
export const textField = {
  height: 56,
  paddingHorizontal: 16,
  gap: 10,
  borderWidth: 1.5,
  // Focus ring: a 4 px halo around the field, in the primary colour at 14%.
  ringWidth: 4,
  ringOpacity: 0.14,
  labelGap: 7,
  labelFontSize: 13,
  errorFontSize: 12,
  errorGap: 6,
  iconSize: 20,
  prefixPaddingEnd: 10,
  strengthSegments: 4,
  strengthHeight: 4,
  strengthGap: 4,
  strengthRadius: 2,
  // Colour of the bar and of its label by level: weak is red, medium is orange, good is green.
  strengthStatus: { 1: 'critical', 2: 'warning', 3: 'good', 4: 'good' },
} as const;

// Colour of the password strength bar and of its label for a level from 1 to 4 (the status colours).
// The status foregrounds are dark: on the light background they read at 6:1 or more, on the dark
// background they do not (about 2:1), so there the light status backgrounds are used (12:1 or more).
export function strengthColor(level: 1 | 2 | 3 | 4, colors: Colors, isDark: boolean): string {
  const status = colors.status[textField.strengthStatus[level]];
  return isDark ? status.background : status.foreground;
}

// Card, badge, avatar and stat metrics, from the prototype CSS (`.card`, `.badge`, `.stat`, `.av`,
// `.av2`, `.stats`, `.kpis`, `.tile`) and the screens 04-provider.png and 18-admin-overview.png.
export const card = {
  padding: 18,
  // Corner radius by card size.
  radius: { sm: 20, md: 24, lg: 26 },
} as const;

export const badge = {
  paddingVertical: 6,
  paddingHorizontal: 11,
  statusPaddingVertical: 5,
  statusPaddingHorizontal: 10,
  gap: 6,
  fontSize: 12,
  iconSize: 14,
} as const;

export const avatar = {
  // Side of the avatar in points, by size.
  sizes: { sm: 32, md: 44, lg: 64, xl: 96 },
  // Initials are this fraction of the avatar side (16 / 44 in the design).
  initialsRatio: 0.36,
  // Bottom corners of the arched variant (the top is a full half circle).
  archBottomRadius: 12,
} as const;

// The camera of the profile photo (components/account/FaceCamera.tsx). The preview is always dark, in
// both modes, so the text and the controls on it are light.
export const camera = {
  background: '#000000',
  // Dims the picture around the face frame.
  mask: 'rgba(0,0,0,0.55)',
  onCamera: lightColors.onPrimary,
  // The face frame: an upright oval, this share of the screen width, taller than wide.
  frameWidthRatio: 0.7,
  frameMaxWidth: 320,
  frameAspect: 1.32,
  frameBorder: 3,
  // Round shutter in the middle of the bottom bar, with a ring around it.
  shutterSize: 72,
  shutterRing: 4,
  shutterGap: 6,
  // Round buttons on the sides of the shutter (close, switch camera).
  controlSize: 48,
  controlIconSize: 24,
  controlBackground: 'rgba(0,0,0,0.4)',
} as const;

export const statRow = {
  paddingVertical: 18,
  compactPaddingVertical: 14,
  compactNumberSize: 22,
  labelFontSize: 12,
  dividerWidth: 1,
} as const;

export const statTile = {
  padding: 16,
  radius: 22,
  gap: 6,
  labelFontSize: 12,
  numberFontSize: 30,
  numberLineHeight: 33,
  deltaIconSize: 16,
  deltaGap: 6,
} as const;

// Sheet, select, toast, segmented control, chip and screen metrics, from the prototype CSS
// (`.scrim`, `.sheet`, `.grab`, `.seg`, `.chip`, `.body`) and docs/design/screens/06-booking-sheet.png.
export const sheet = {
  scrim: 'rgba(24,19,14,0.42)',
  blurIntensity: 10,
  handleWidth: 42,
  handleHeight: 5,
  handleRadius: 3,
  handleGap: 16,
  paddingTop: 12,
  paddingBottom: 30,
  // The sheet is at most this share of the screen height.
  maxHeightRatio: 0.9,
  // Drag down further than this (points) or faster than this (points / ms) to close it.
  closeDistance: 80,
  closeVelocity: 0.8,
} as const;

export const select = {
  optionHeight: 56,
  optionGap: 14,
  radioSize: 22,
  radioBorderWidth: 2,
  radioDotSize: 10,
  chevronSize: 20,
} as const;

// The toast is a dark pill in both light and dark mode (like the tab bar and the alert tile), so it
// uses fixed tokens: ink background, cream text, the dark-mode icon colours.
export const toast = {
  background: lightColors.text,
  text: lightColors.surface,
  border: darkColors.line,
  success: darkColors.success,
  error: darkColors.error,
  info: lightColors.onDarkMuted,
  paddingVertical: 14,
  paddingHorizontal: 18,
  gap: 10,
  iconSize: 20,
  // How long it stays on screen (ms) and the gap above the tab bar.
  duration: 3000,
  offsetAboveBar: 12,
  maxWidth: 480,
} as const;

export const segmented = {
  padding: 4,
  radius: 16,
  pillRadius: 12,
  itemHeight: 44,
  fontSize: 13,
  // Soft shadow of the sliding pill.
  pillShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 2,
  },
} as const;

export const chip = {
  paddingVertical: 10,
  paddingHorizontal: 14,
  fontSize: 13,
  gap: 8,
  borderWidth: 1,
  iconSize: 14,
} as const;

export const screen = {
  // The content panel overlaps the hero by this much, and starts this far below its top edge.
  heroOverlap: 28,
  contentPaddingTop: 26,
  // Backdrop over the status bar: light blur, and the sand colour at this opacity on top of it.
  statusBarBlur: 20,
  statusBarOpacity: 0.85,
} as const;

// Home screen metrics, from the prototype CSS (`.hero`, `.glass`, `.dark`, `.proof`) and the screens
// 02-home.png and 03-home-scrolled.png. The hero, the glass card and the trust section sit on dark
// photos or dark olive in both modes, so their text uses fixed tokens (like the toast).
export const home = {
  // White text on the hero photo and on the deep olive section, in both modes.
  onDark: lightColors.onPrimary,
  // Entrance: items rise by `rise` points while fading in, `stagger` ms apart; headline lines
  // slide up from their mask `lineStagger` ms apart (proxiservice-motion).
  reveal: { rise: 24, stagger: 70, lineStagger: 90, startDelay: 150 },
  hero: {
    height: 540,
    // The media starts this far above the hero, so the parallax never shows a gap at the top.
    mediaOverflow: 20,
    copyBottom: 86,
    // Hero moves at 0.35x the scroll speed and zooms by scrollY / zoomDivisor (design-system.md, 6).
    parallax: 0.35,
    zoomDivisor: 2400,
    // Dark top, clear middle, deep olive bottom. Drawn by React Native itself (no extra package).
    shade:
      'linear-gradient(180deg, rgba(24,19,14,0.5) 0%, rgba(24,19,14,0) 26%, rgba(24,19,14,0.15) 50%, rgba(36,40,22,0.92) 100%)',
    greeting: '#E3D9CB',
    greetingFontSize: 13,
    greetingGap: 12,
    buttonMarginTop: 18,
    // Room under each headline line so the mask of the line reveal does not cut descenders.
    lineMaskPadding: 8,
    headlineMinFontScale: 0.6,
  },
  topBar: {
    paddingVertical: 8,
    rowHeight: 48,
    locationGap: 6,
    gap: 12,
    iconSize: 22,
    blurIntensity: 20,
    // The glass of the scrolled bar is the surface colour of the mode at this opacity (0.9 is the
    // light glass of the design). Its ink and hairline are the text and line colours of the mode.
    glassOpacity: 0.9,
  },
  assistant: {
    ink: lightColors.text,
    inkMuted: lightColors.textMuted,
    overlap: 64,
    marginHorizontal: 16,
    padding: 8,
    paddingStart: 18,
    radius: 22,
    gap: 12,
    goSize: 48,
    goRadius: 16,
    goIconSize: 22,
    blurIntensity: 20,
    titleFontSize: 15,
    subtitleFontSize: 13,
  },
  // The "Métiers" rail (docs/design/screens/02-home.png): tall photo cards, 132 x 176, in a snap list.
  trades: {
    paddingTop: 32,
    headingGap: 18,
    cardWidth: 132,
    cardHeight: 176,
    gap: 12,
    textPadding: 12,
    textGap: 2,
    nameFontSize: 15,
    nameLineHeight: 19,
    countFontSize: 12,
    countLineHeight: 16,
    // Clear on the top of the photo, dark under the text so it stays readable on any photo.
    shade: 'linear-gradient(180deg, rgba(24,19,14,0) 38%, rgba(24,19,14,0.86) 100%)',
    skeletonCount: 4,
    // Cards reveal one after the other, the first six only (proxiservice-motion).
    revealMax: 6,
    imageFade: 300,
    errorGap: 12,
  },
  trust: {
    marginTop: 40,
    paddingTop: 34,
    paddingBottom: 40,
    radius: 30,
    leadGap: 10,
    statsMarginTop: 22,
    statsPaddingTop: 16,
    divider: 'rgba(239,232,220,0.15)',
    numberSize: 28,
    // Count-up (design-system.md, 6): 1.2 s with `ease`, once, when the numbers come into view.
    countUpDuration: 1200,
    // The numbers start counting when this many points of the section are on screen.
    revealOffset: 120,
  },
} as const;

// Provider cards, from the prototype CSS and the screens 03-home-scrolled.png (editorial card) and
// 12-search-results.png (provider row). The chip on the photo is dark in both modes (it sits on a photo).
export const search = {
  editorial: {
    width: 276,
    height: 350,
    radius: radius.editorialCard,
    gap: 12,
    // The trade badge (top start) and the rating chip (top end) sit this far from the photo edges.
    inset: 14,
    chipBackground: 'rgba(24,19,14,0.66)',
    chipPaddingVertical: 6,
    chipPaddingHorizontal: 11,
    chipGap: 4,
    chipFontSize: 12,
    textMarginTop: 14,
    textGap: 2,
    nameFontSize: 18,
    nameLineHeight: 22,
    metaFontSize: 13,
    metaLineHeight: 19,
  },
  row: {
    photoWidth: 96,
    photoHeight: 112,
    photoRadius: radius.icon,
    gap: 16,
    paddingVertical: 12,
    textGap: 3,
    nameFontSize: 19,
    nameLineHeight: 23,
    metaFontSize: 13,
    metaGap: 10,
    descriptionFontSize: 14,
    descriptionLineHeight: 20,
    priceFontSize: 16,
    imageFade: 300,
  },
  // The search screen (12-search-results.png).
  screen: {
    headerGap: 10,
    fieldHeight: 52,
    fieldPaddingHorizontal: 14,
    fieldGap: 10,
    iconSize: 20,
    chipsGap: 8,
    chipsMarginTop: 14,
    toggleMarginTop: 16,
    countMarginTop: 18,
    countFontSize: 14,
    listMarginTop: 4,
    messageGap: 12,
    messagePadding: 24,
    skeletonCount: 5,
    skeletonRadius: 12,
    skeletonLineHeight: 16,
    placeholderHeight: 320,
    sheetGap: 18,
    sheetChipsGap: 8,
    sheetMaxHeight: 460,
  },
} as const;

// Register and login screens, from the prototype CSS (`.role`, `.circ`) and the screens
// 10-login.png and 11-register.png.
export const auth = {
  // White text on the dark gradient over the role photos, in both modes.
  onDark: lightColors.onPrimary,
  // Round back button at the top.
  backSize: 44,
  backIconSize: 22,
  headerGap: 8,
  titleGap: 6,
  // The two photo cards that choose the role.
  role: {
    height: 190,
    radius: 22,
    gap: 10,
    borderWidth: 2,
    tickSize: 28,
    tickInset: 10,
    tickIconSize: 16,
    captionPaddingTop: 40,
    captionPadding: 12,
    captionFontSize: 16,
    captionLineHeight: 18,
    // Transparent at the top, ink at 85% at the bottom (the caption stays readable on any photo).
    scrim: 'linear-gradient(180deg, rgba(36,28,23,0) 0%, rgba(36,28,23,0.85) 100%)',
  },
  // Space between the title block, the role cards, the fields and the button.
  sectionGap: 22,
  fieldGap: 16,
  // Photo at the top of the login screen (10-login.png), with the logo over a dark band.
  hero: {
    height: 330,
    scrim: 'linear-gradient(180deg, rgba(36,28,23,0.55) 0%, rgba(36,28,23,0) 45%)',
    logoTop: 64,
  },
} as const;

// '#RRGGBB' + 0..1 opacity -> 'rgba(r,g,b,a)'.
export function withAlpha(hex: string, opacity: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${opacity})`;
}

export type Theme = {
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: Colors;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
  tabBar: typeof tabBar;
  button: typeof button;
  textField: typeof textField;
  card: typeof card;
  badge: typeof badge;
  avatar: typeof avatar;
  camera: typeof camera;
  statRow: typeof statRow;
  statTile: typeof statTile;
  sheet: typeof sheet;
  select: typeof select;
  toast: typeof toast;
  segmented: typeof segmented;
  chip: typeof chip;
  screen: typeof screen;
  home: typeof home;
  search: typeof search;
  auth: typeof auth;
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
  button,
  textField,
  card,
  badge,
  avatar,
  camera,
  statRow,
  statTile,
  sheet,
  select,
  toast,
  segmented,
  chip,
  screen,
  home,
  search,
  auth,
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
  // Every screen uses the theme: this makes them render again when the language changes in the picker.
  useAppLocale();
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
