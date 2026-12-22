# Design system: Atelier (Terre & Olive)

The rules and values every screen and component of the app follows. It comes from [README.md](README.md), which comes from the team's `DESIGN.md`. The same values are in [tokens.json](tokens.json): M4 imports that file into `mobile/src/lib/theme.ts`. **README.md, this file and `tokens.json` must always say the same thing.** If you change one, change the three.

`mobile/src/lib/theme.ts` and `motion.ts` are built from this file. The AI tools read it through the project skills in `.claude/skills/` (design, screen, motion, media, a11y-i18n, charts and ui-review); update the skills when this file changes.

## 1. Colours

Every colour is a token with a light and a dark value. Never write a hex in a screen: read the token from the theme.

| Token                      | Light     | Dark      | Used for                                                                                                                                                                                    |
| -------------------------- | --------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primary` (olive)          | `#5F6B3A` | `#8E9A5E` | main buttons, active tab, checks                                                                                                                                                            |
| `primaryDeep` (deep olive) | `#2C321C` | `#1B1E13` | dark sections, success screen, assistant, selected day                                                                                                                                      |
| `primaryDeep2`             | `#394126` | `#252A1A` | text on light olive badges                                                                                                                                                                  |
| `accent` (terracotta)      | `#B5562F` | `#D0714A` | fills only: the one action button of a screen (Commencer, Trouver un artisan, Confirmer, assistant button), selected time slot, progress bar, destination pin; text only at 24 px or larger |
| `accentText`               | `#9C4524` | `#E08A63` | links and small terracotta text (always this, never `accent`)                                                                                                                               |
| `accentSoft`               | `#F4DDD1` | `#3A2418` | background of trade badges and "Nouveau" badges                                                                                                                                             |
| `onAccentSoft`             | `#8E3F1F` | `#E08A63` | text and icons on `accentSoft`                                                                                                                                                              |
| `onPrimary`                | `#FFFFFF` | `#171A10` | labels and icons on olive (`primary`) buttons                                                                                                                                               |
| `onAccent`                 | `#FFFFFF` | `#171A10` | labels and icons on terracotta (`accent`) fills                                                                                                                                             |
| `background` (sand)        | `#F3ECE2` | `#171A10` | screen background                                                                                                                                                                           |
| `surface` (cream)          | `#FBF8F3` | `#22261A` | cards, bottom sheets, inputs                                                                                                                                                                |
| `surfaceAlt`               | `#E7DCCB` | `#2C3122` | segmented control track, placeholders                                                                                                                                                       |
| `text` (ink)               | `#241C17` | `#F1EADF` | main text                                                                                                                                                                                   |
| `textMuted`                | `#6F6257` | `#A9A391` | secondary text                                                                                                                                                                              |
| `line`                     | `#E1D6C6` | `#3A3F2C` | dividers, borders                                                                                                                                                                           |
| `onDarkMuted`              | `#B9B79F` | `#B9B79F` | secondary text on deep olive                                                                                                                                                                |
| `success`                  | `#9DC26A` | `#9DC26A` | "online" dot                                                                                                                                                                                |
| `disabled`                 | `#B7AF9F` | `#4A4A3C` | disabled buttons                                                                                                                                                                            |
| `error`                    | `#B3261E` | `#F28B82` | field errors: the message, its alert icon and the 1.5 px field border (always an icon and a message; `status.critical` is for badges only)                                                  |

Rules:

- **The orange touch.** Terracotta (`accent`) is for the ONE action that moves the user forward on a screen: Commencer, Trouver un artisan, Confirmer, the assistant button. At most one terracotta button per screen. Every other main button is olive (`primary`).
- **Small terracotta accents** are allowed: prices and links in `accentText`, trade and "Nouveau" badges on `accentSoft` with `onAccentSoft` text, the selected time slot, the welcome progress bar, the destination pin. Large areas stay sand, cream and olive.
- Terracotta **text** (links, small labels) is always `accentText`. `accent` is for fills, and for text at 24 px or larger.
- The label on an olive or terracotta button is `onPrimary` / `onAccent`: white in light mode, dark ink (`#171A10`) in dark mode.
- White text only on olive, deep olive, terracotta or a dark photo gradient. Elsewhere use `text` or `textMuted`.
- **Errors** use `error` for the message, its alert icon and the field border, always together: an icon, a message and the colour. `status.critical` is only for badges.
- **Floating tab bar in dark mode** is solid terracotta (`#D0714A`): the only terracotta that is not an action button or a small accent.
- Photos and videos get a light grade so they match: `saturate 0.82, contrast 1.04, sepia 0.08`.

### Status colours (badges)

Always an icon and a word, never the colour alone.

| Status   | Text      | Background |
| -------- | --------- | ---------- |
| good     | `#335220` | `#DFEBD3`  |
| warning  | `#7A4E0B` | `#F6E7CC`  |
| critical | `#8C1D18` | `#F6DEDB`  |

### Password strength bar

The strength bar and its label use the status colours by level: 1 critical, 2 warning, 3 and 4 good. The label always says the level in words. In light mode the bar uses the status text colour (6:1 or more on the page). In dark mode the status text colours reach only about 2:1, so the bar uses the status **background** colour instead (12:1 or more): `#F6DEDB`, `#F6E7CC`, `#DFEBD3`. The code is `strengthColor` in `mobile/src/lib/theme.ts`.

### Login and register

The two role cards are 190 high with a 22 radius and a 2 border when selected, with a 28 tick. The text over the role photos and the login hero is always white (`auth.onDark`), on a dark gradient, in both modes. The login hero photo is 330 high. The exact values are in `components.auth` of `tokens.json`.

### Glass and overlays

- Glass (floating search card, scrolled top bar): `rgba(251,248,243,.9)` + blur 20 (`expo-blur`).
- Floating tab bar: `rgba(36,28,23,.86)` + blur.

## 2. Typography

Two families: **Bricolage Grotesque** (headings, numbers, prices) and **Manrope** (everything else). In Expo: `@expo-google-fonts/bricolage-grotesque` and `@expo-google-fonts/manrope` (ask before installing: it is a new package).

| Style        | Font                | Weight | Size / line height | Letter spacing                 |
| ------------ | ------------------- | ------ | ------------------ | ------------------------------ |
| `display`    | Bricolage Grotesque | 800    | 44 / 42            | -1.1                           |
| `title`      | Bricolage Grotesque | 800    | 30 / 31            | -0.6                           |
| `heading`    | Bricolage Grotesque | 600    | 21 / 24            | -0.2                           |
| `quote`      | Bricolage Grotesque | 400    | 18 / 27            | 0                              |
| `number`     | Bricolage Grotesque | 800    | 26                 | 0                              |
| `body`       | Manrope             | 500    | 15 / 23            | 0                              |
| `bodyStrong` | Manrope             | 700    | 15 / 23            | 0                              |
| `button`     | Manrope             | 800    | 16                 | 0                              |
| `small`      | Manrope             | 600    | 13 / 19            | 0                              |
| `tiny`       | Manrope             | 700    | 11-12              | 0                              |
| `logo`       | Bricolage Grotesque | 600    | 14                 | 4 (spaced capitals, logo only) |

No all-caps labels anywhere except the logo. Where the table gives no line height or spacing, the design does not specify one: do not invent it.

Text must keep working at font scale 1.3 without being clipped.

## 3. Spacing, radius and shadows

- **Spacing scale:** 4, 8, 12, 16, 22, 28, 34, 40. Page side padding is 22.
- **Radius:**

| Where                   | Radius      |
| ----------------------- | ----------- |
| thumbnails              | 12          |
| time slots              | 14          |
| inputs and icon buttons | 16          |
| day chips               | 18          |
| category cards          | 20          |
| quotes                  | 22          |
| editorial cards         | 26          |
| top corners of a sheet  | 28          |
| buttons, chips, tab bar | full (pill) |

- **Buttons:** height 58, fully rounded. **Action** = terracotta with `onAccent` label (the one forward action of a screen). **Primary** = olive with `onPrimary` label (every other main button). **Secondary** = cream with ink text and a round dark arrow on the right.
- **Shadows:** soft and low.
  - Floating search: `0 20 40 -24 rgba(0,0,0,.6)` (x y blur spread colour).
  - Floating tab bar: `0 18 34 -16 rgba(0,0,0,.7)`.
  - React Native has no negative spread: approximate with a low `shadowOpacity` and a small offset, and compare with the screens.

## 4. Layout patterns

- **Floating tab bar:** a centred pill, 24 from the bottom (or the bottom safe area if larger). The active tab is a pill with icon + label; the others are icons only. It hides when scrolling down and comes back when scrolling up.
  - Light mode: dark glass `rgba(36,28,23,.86)` + blur 20, inactive icons `#B9B79F`, active pill cream `#FBF8F3` with ink `#241C17` icon and label.
  - Dark mode: **solid terracotta `#D0714A`** (opacity 1, no blur), inactive icons `#171A10`, active pill `#171A10` with `#F1EADF` icon and label. Contrast: bar against the page 5.2:1, icons 5.2:1, active label 14.8:1.
  - The solid terracotta bar in dark mode is the **only exception to the orange-touch rule**: it is navigation, not an action.
- **Hero:** full-width video or photo with a gradient (dark top, deep olive bottom), headline at the bottom left.
- **Content sheet:** the content after a hero starts in a sand panel with 28 top corners that overlaps the hero by 28.
- **Rails:** horizontal lists with snap, 22 left padding, 12 gap.
- **Bottom sheet:** cream `surface`, 28 top radius, a 42 × 5 drag handle, over a dimmed backdrop (`rgba(24,19,14,.42)`) with a light blur. It slides up smoothly and **never bounces**: 380 ms open, 260 ms close, both with `ease`. It closes on a backdrop tap, a drag down on the handle and the Android back button.
- **SegmentedControl:** track `surfaceAlt`, 4 padding, radius 16, items 44 high. The selected pill slides with `spring` and is `surface` (cream) in light mode and `line` (`#3A3F2C`, lighter than the track) in dark mode.
- **Status-bar band:** `Screen` puts a band in the `background` (sand) colour at 85% over a light blur (opaque on Android) over the top safe-area inset, always above the scrolling content, so content never runs under the clock. With a hero, the hero stays under the status bar and the band appears only after the hero has scrolled away.
- **Sticky bottom action:** price on the left ("À partir de" + big number), primary button on the right, on a sand gradient.

## 5. Icons

Feather from `@expo/vector-icons`, stroke 1.8, size 22. An icon-only button always has an accessibility label.

## 6. Motion

All motion with Reanimated. **Respect "reduce motion"** (`AccessibilityInfo`): no parallax, no auto-playing videos, instant transitions.

**Screen transitions.** A screen opened on top of another fades in during `dur.fast` (250 ms), no slide; a tab change is instant (only the pill of the tab bar moves); with reduce motion nothing is animated. In code: `useStackScreenOptions()` (`lib/transitions.ts`).

**Haptics.** Light only (`expo-haptics`, through `haptic()` in `lib/haptics.ts`): a selection tick when a segmented control changes, a success pulse after a login or a registration, an error pulse when they fail. Nothing on a simple press.

| Name     | Reanimated                                                                    | Duration     | Where                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ease`   | `Easing.bezier(0.22, 0.8, 0.2, 1)`                                            | 350-900 ms   | screen transitions, fades, reveals                                                                                                                                  |
| `spring` | `withSpring(value, { damping: 18, stiffness: 180, overshootClamping: true })` | n/a          | small sliding things only: segmented pill, day marker, tab bar pill, selected slot, press scale. `overshootClamping` stops anything from visibly passing its target |
| `sheet`  | `withTiming(0, { duration: 380, easing: ease })` to open, 260 ms to close     | 380 / 260 ms | bottom sheets (Sheet, Select): a smooth slide, **no spring, no bounce**                                                                                             |

| Moment           | What happens                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome          | 3 videos crossfade every 4 s with a slow zoom (1.08 → 1); progress bar of 3 segments; logo letters appear one by one (50 ms apart); headline lines slide up from a mask (90 ms apart) |
| Welcome → Home   | welcome scales to 1.12 and fades out (900 ms) while home appears                                                                                                                      |
| Home scroll      | hero moves at 0.35× scroll speed (parallax); top bar becomes glass after the hero; tab bar hides on scroll down; trust numbers count up once (1.2 s, ease-out)                        |
| Card → Provider  | shared element: the card photo grows into the 470-high header (750 ms `ease`); then the provider content rises in, 70 ms apart                                                        |
| Provider gallery | thumbnails on the right; the selected photo crossfades (600 ms) and settles from scale 1.06                                                                                           |
| Booking sheet    | dim + light blur behind; sheet slides up smoothly (380 ms, `ease`, no bounce); service pill and day marker slide with `spring`; the price rolls (old number up and out, new one in)   |
| Confirm          | button shrinks into a 58 circle with a spinner; the success screen opens as a growing circle from the button (900 ms); the check draws itself; the summary card rises                 |
| Tracking         | animated dashed route with a moving marker; the 4 steps fill one after another (Demande envoyée → Acceptée → Sur place → Terminé, no "En route")                                      |
| Assistant        | typing dots, then the answer and the artisan cards rise in one by one                                                                                                                 |

The exact timings of the other moments are in the CSS of [prototype/index.html](prototype/index.html) and in the walkthrough [video/atelier-parcours-complet.mp4](video/atelier-parcours-complet.mp4).

## 7. Media

- **Photos:** Pexels / Unsplash (free licence), graded as above, served at 720 px.
- **Videos:** Mixkit (free licence), 720p, 7 s loops, muted, `expo-video`, poster image while loading. Keep each under 1 MB.

## 8. Accessibility

- **Touch targets:** at least 48 × 48 (project minimum 44 pt). Use `hitSlop` for small icons.
- **Contrast: AA.** Every text colour pair of the tokens passes WCAG AA (4.5:1 for normal text, 3:1 for text of 24 px or larger and for UI shapes). The measured ratios are below.
- **Errors:** an alert icon and a message always come with the `error` colour. The field border (1.5 px) only needs 3:1, which it has.
- **Colour is never the only signal.** Olive and terracotta look almost the same to people with red-green colour blindness (measured ΔE 1.2). Never use them as the only difference between two things: the selected slot is also scaled and its label changes the button text; statuses always have an icon and a word.
- **Reduce motion:** see section 6.
- **Font scale:** the layout works at 1.3 without clipping.
- **Screens:** labels on every control, safe areas, keyboard avoiding, French / Arabic / English with RTL for Arabic, light and dark.
- **Charts:** one series in olive, highlight by dimming the others, never olive against terracotta.

### Measured contrast (WCAG ratio)

| Pair                                           | Light            | Dark |
| ---------------------------------------------- | ---------------- | ---- |
| `text` on `background`                         | 14.3             | 14.8 |
| `text` on `surface`                            | 15.8             | 12.9 |
| `text` on `surfaceAlt`                         | 12.4             | 11.2 |
| `textMuted` on `background`                    | 5.0              | 7.0  |
| `textMuted` on `surface`                       | 5.6              | 6.1  |
| `accentText` on `background`                   | 5.4              | 6.7  |
| `accentText` on `surface`                      | 6.0              | 5.9  |
| `onPrimary` on `primary`                       | 5.7              | 5.8  |
| `onAccent` on `accent`                         | 4.8              | 5.2  |
| `onAccentSoft` on `accentSoft`                 | 5.6              | 5.5  |
| `error` on `background`                        | 5.6              | 7.4  |
| `error` on `surface`                           | 6.2              | 6.5  |
| `error` on `surfaceAlt`                        | 4.8              | 5.6  |
| tab bar: inactive icons on the bar             | 5.6              | 5.2  |
| tab bar: bar against the page                  | n/a (dark glass) | 5.2  |
| tab bar: active label on the active pill       | 15.8             | 14.8 |
| `onDarkMuted` on `primaryDeep`                 | 6.5              | 8.3  |
| `primary` on `background` (olive text or icon) | 4.9              | 5.8  |
| `primary` on `surface`                         | 5.4              | 5.1  |
| status good `#335220` on `#DFEBD3`             | 7.2              | n/a  |
| status warning `#7A4E0B` on `#F6E7CC`          | 5.9              | n/a  |
| status critical `#8C1D18` on `#F6DEDB`         | 7.1              | n/a  |

Every pair above passes AA. Three things to respect so it stays true:

- **`textMuted` on `surfaceAlt`** is 4.3 in light mode (5.3 in dark): below 4.5. Do not put `textMuted` text on `surfaceAlt` (the segmented control track, placeholders): use `text` there.
- **`accent` as text** (`#B5562F` on sand is 4.1) only passes for text of 24 px or larger. Small terracotta text uses `accentText`.
- **Dark `accentText`** (`#E08A63`) is a lighter terracotta than dark `accent` (`#D0714A`), and the same colour as dark `onAccentSoft`. It passes on the dark background (6.7), the dark surface (5.9), `surfaceAlt` (5.1) and `accentSoft` (5.5).

White on the dark-mode buttons would only be 3.0 (olive) and 3.4 (terracotta), which is why dark mode uses `onPrimary` / `onAccent` = `#171A10` instead.

The clickable prototype in `prototype/` and the PNGs in `screens/` already show the orange touch, `accentText` and `accentSoft`, but they were drawn before the `textMuted` contrast fix and still use the older, lighter `textMuted`. The prototype has no dark mode. The tables here and in `tokens.json` win over what the images show.
