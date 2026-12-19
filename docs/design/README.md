# ProxiService design: "Atelier" (Terre & Olive)

The chosen design for the mobile app. Warm and professional: real photos and short craft videos, earthy colours, large Bricolage Grotesque headings, calm and smooth motion.

## What is in this folder

| Folder | What it is |
|---|---|
| `screens/` | PNG of the 20 screens (client, auth, provider, admin) at 2x. `00-overview.png` shows them all together |
| `video/atelier-parcours-complet.mp4` | 50-second walkthrough with every transition, the motion reference |
| `prototype/` | The clickable HTML prototype the screens come from (open `prototype/index.html` with a local server, e.g. `npx serve prototype`). Exact colours, sizes and timings are in its CSS |

## Colours

| Token | Light | Dark (M17) | Used for |
|---|---|---|---|
| `primary` (olive) | `#5F6B3A` | `#8E9A5E` | main buttons, active tab, checks |
| `primaryDeep` (deep olive) | `#2C321C` | `#1B1E13` | dark sections, success screen, assistant, selected day |
| `primaryDeep2` | `#394126` | `#252A1A` | text on light olive badges |
| `accent` (terracotta) | `#B5562F` | `#D0714A` | fills only: the one action button of a screen (Commencer, Trouver un artisan, Confirmer, assistant button), selected time slot, progress bar, destination pin; text only at 24 px or larger |
| `accentText` | `#9C4524` | `#E08A63` | links and small terracotta text (always this, never `accent`) |
| `accentSoft` | `#F4DDD1` | `#3A2418` | background of trade badges and "Nouveau" badges |
| `onAccentSoft` | `#8E3F1F` | `#E08A63` | text and icons on `accentSoft` |
| `onPrimary` | `#FFFFFF` | `#171A10` | labels and icons on olive (`primary`) buttons |
| `onAccent` | `#FFFFFF` | `#171A10` | labels and icons on terracotta (`accent`) fills |
| `background` (sand) | `#F3ECE2` | `#171A10` | screen background |
| `surface` (cream) | `#FBF8F3` | `#22261A` | cards, bottom sheets, inputs |
| `surfaceAlt` | `#E7DCCB` | `#2C3122` | segmented control track, placeholders |
| `text` (ink) | `#241C17` | `#F1EADF` | main text |
| `textMuted` | `#6F6257` | `#A9A391` | secondary text |
| `line` | `#E1D6C6` | `#3A3F2C` | dividers, borders |
| `onDarkMuted` | `#B9B79F` | `#B9B79F` | secondary text on deep olive |
| `success` | `#9DC26A` | `#9DC26A` | "online" dot |
| `disabled` | `#B7AF9F` | `#4A4A3C` | disabled buttons |
| `error` | `#B3261E` | `#F28B82` | field errors: the message, its alert icon and the 1.5 px field border (always an icon and a message; `status.critical` is for badges only) |

Photos and videos get a light grade so they match: `saturate 0.82, contrast 1.04, sepia 0.08`.

## Typography

Two families: **Bricolage Grotesque** (headings, numbers, prices) and **Manrope** (everything else). In Expo: `@expo-google-fonts/bricolage-grotesque` and `@expo-google-fonts/manrope`.

| Style | Font | Size / line height | Letter spacing |
|---|---|---|---|
| `display` | Bricolage 800 | 44 / 42 | -1.1 |
| `title` | Bricolage 800 | 30 / 31 | -0.6 |
| `heading` | Bricolage 600 | 21 / 24 | -0.2 |
| `quote` | Bricolage 400 | 18 / 27 | 0 |
| `number` | Bricolage 800 | 26 | 0 |
| `body` | Manrope 500 | 15 / 23 | 0 |
| `bodyStrong` | Manrope 700 | 15 / 23 | 0 |
| `button` | Manrope 800 | 16 | 0 |
| `small` | Manrope 600 | 13 / 19 | 0 |
| `tiny` | Manrope 700 | 11-12 | 0 |
| `logo` | Bricolage 600 | 14 | 4 (spaced capitals, logo only) |

No all-caps labels anywhere else.

## Spacing, radius, shadows

- Spacing scale: 4, 8, 12, 16, 22 (page side padding), 28, 34, 40.
- Radius: 12 (thumbnails), 14 (slots), 16 (inputs, icons), 18 (day chips), 20 (category cards), 22 (quotes), 26 (editorial cards), 28 (sheet top corners), full (buttons, chips, nav).
- Buttons: height 58, fully rounded. **Action (terracotta)** = the one action that moves the user forward on that screen: Commencer, Trouver un artisan, Confirmer la réservation, the assistant button. **Primary (olive)** = every other main button (Réserver, Se connecter, Accepter, Valider), label `onPrimary`. **Secondary** = cream with ink text and a round dark arrow on the right.
- The orange touch: at most one terracotta button per screen, plus small terracotta accents (prices and links in `accentText`, trade badges on `accentSoft`, the selected slot, the welcome progress bar). Large areas stay sand, cream and olive.
- Shadows: soft and low, e.g. `0 20 40 -24 rgba(0,0,0,.6)` for floating search, `0 18 34 -16 rgba(0,0,0,.7)` for the floating tab bar.
- Glass: light `rgba(251,248,243,.9)`, dark `rgba(34,38,26,.92)` + blur 20 (expo-blur) for the floating search card and the scrolled top bar.

## Layout patterns

- **Floating tab bar:** a centred pill, 24 from the bottom (or the bottom safe area if larger). The active tab is a pill with icon + label; the others are icons only. It hides when scrolling down and comes back when scrolling up.
  - Light mode: dark glass `rgba(36,28,23,.86)` + blur 20, inactive icons `#B9B79F`, active pill cream `#FBF8F3` with ink `#241C17` icon and label.
  - Dark mode: **solid terracotta `#D0714A`** (opacity 1, no blur), inactive icons `#171A10`, active pill `#171A10` with `#F1EADF` icon and label. Contrast: bar against the page 5.2:1, icons 5.2:1, active label 14.8:1.
  - The solid terracotta bar in dark mode is the **only exception to the orange-touch rule**: it is navigation, not an action.
- **Hero:** full-width video or photo with a gradient (dark top, deep olive bottom), headline at the bottom left.
- **Content sheet:** the content after a hero starts in a sand panel with 28 top corners that overlaps the hero by 28.
- **Rails:** horizontal lists with snap, 22 left padding, 12 gap.
- **Sticky bottom action:** price on the left ("À partir de" + big number), primary button on the right, on a sand gradient.
- **Bottom sheet:** cream `surface`, 28 top radius, a 42 × 5 drag handle, over a dimmed backdrop (`rgba(24,19,14,.42)`) with a light blur. It slides up smoothly and **never bounces**: 380 ms open, 260 ms close, both with `ease`. It closes on a backdrop tap, a drag down on the handle and the Android back button.
- **SegmentedControl:** track `surfaceAlt`, 4 padding, radius 16, items 44 high. The selected pill slides with `spring` and is `surface` (cream) in light mode and `line` (`#3A3F2C`, lighter than the track) in dark mode.
- **Status-bar band:** `Screen` puts a band in the `background` (sand) colour at 85% over a light blur (opaque on Android) over the top safe-area inset, always above the scrolling content, so content never runs under the clock. With a hero, the hero stays under the status bar and the band appears only after the hero has scrolled away.
- **Icons:** Feather from `@expo/vector-icons`, stroke 1.8, size 22.

## Motion

All motion with Reanimated. Respect "reduce motion" (AccessibilityInfo): no parallax, no auto-playing videos, instant transitions.

| Name | Curve | Duration | Where |
|---|---|---|---|
| `ease` | `Easing.bezier(0.22, 0.8, 0.2, 1)` | 350-900 ms | screen transitions, fades, reveals |
| `spring` | `withSpring(value, { damping: 18, stiffness: 180, overshootClamping: true })` | | small sliding things only: segmented pill, day marker, tab bar pill, selected slot, press scale. `overshootClamping` stops anything from visibly passing its target |
| `sheet` | `withTiming(0, { duration: 380, easing: ease })` to open, 260 ms to close | 380 / 260 ms | bottom sheets (Sheet, Select): a smooth slide, **no spring, no bounce** |

| Moment | What happens |
|---|---|
| Welcome | 3 videos crossfade every 4 s with a slow zoom (1.08 → 1); progress bar of 3 segments; logo letters appear one by one (50 ms apart); headline lines slide up from a mask (90 ms apart) |
| Welcome → Home | welcome scales to 1.12 and fades out (900 ms) while home appears |
| Home scroll | hero moves at 0.35× scroll speed (parallax); top bar becomes glass after the hero; tab bar hides on scroll down; trust numbers count up once (1.2 s, ease-out) |
| Card → Provider | shared element: the card photo grows into the 470-high header (750 ms `ease`); then the provider content rises in, 70 ms apart |
| Provider gallery | thumbnails on the right; the selected photo crossfades (600 ms) and settles from scale 1.06 |
| Booking sheet | dim + light blur behind; sheet slides up smoothly (380 ms, `ease`, no bounce); service pill and day marker slide with `spring`; the price rolls (old number up and out, new one in) |
| Confirm | button shrinks into a 58 circle with a spinner; the success screen opens as a growing circle from the button (900 ms); the check draws itself; the summary card rises |
| Tracking | animated dashed route with a moving marker; the 4 steps fill one after another (Demande envoyée → Acceptée → Sur place → Terminé, no "En route") |
| Assistant | typing dots, then the answer and the artisan cards rise in one by one |

## Media

- Photos: Pexels / Unsplash (free licence), graded as above, served at 720 px.
- Videos: Mixkit (free licence), 720p, 7 s loops, muted, `expo-video`, poster image while loading. Keep each under 1 MB.

## Screens

All 20 screens are in `screens/` (2x PNG) and in the prototype (`prototype/index.html`; open a single screen with `#s=login`, `#s=register`, `#s=search`, `#s=bookings`, `#s=chat`, `#s=requests`, `#s=agenda`, `#s=services`, `#s=overview`, `#s=providers`, `#s=reports`).

| # | Screen | Role |
|---|---|---|
| 01-09 | welcome, home, home scrolled, provider, provider scrolled, booking sheet, booking confirmed, booking tracking, assistant | client |
| 10-11 | login, register (role choice, field error, password strength) | all |
| 12-14 | search results, bookings, booking chat | client |
| 15-17 | requests (accept / decline), agenda (day timeline), services (+ service zone) | provider |
| 18-20 | overview (stat tiles + charts), providers to validate, reports | admin |

## Colour accessibility

- Olive and terracotta look almost the same to people with red-green colour blindness (measured ΔE 1.2). Never use them as the only difference between two things: the selected slot is also scaled and its label changes the button text; statuses always have an icon and a word.
- Status colours (badges), always with an icon + label. Light: good `#335220` on `#DFEBD3`, warning `#7A4E0B` on `#F6E7CC`, critical `#8C1D18` on `#F6DEDB`. Dark: good `#9DC26A` on `#26331A`, warning `#E8B95E` on `#3A2F16`, critical `#F28B82` on `#3D2120`.
- Charts: one series in olive, highlight by dimming the others, never olive vs terracotta (see `proxiservice-charts`).

## AI skills (in `skills/`)

Seven project skills that make every AI tool (Claude Code, Copilot, Cursor) follow this design. They go in `.claude/skills/` and are copied to `.github/skills/` and `.cursor/skills/` by `scripts/sync-skills.sh`.

| Skill | Use it for |
|---|---|
| `proxiservice-design` | any visual work: tokens, fonts, patterns, hard rules (replaces the old one) |
| `proxiservice-screen` | building a screen: structure, data hook, loading / empty / error / offline states, forms |
| `proxiservice-motion` | animations: exact curves, shared element, sheet, parallax, reduce motion |
| `proxiservice-media` | photos and videos: expo-image, expo-video, sizes, uploads, licences |
| `proxiservice-a11y-i18n` | fr / ar (RTL) / en, Tunisian formats, accessibility |
| `proxiservice-ui-review` | the checklist before ticking a UI step or approving a UI PR |
| `proxiservice-charts` | stat tiles and charts (admin, provider earnings): form, colour, marks, tooltips |
