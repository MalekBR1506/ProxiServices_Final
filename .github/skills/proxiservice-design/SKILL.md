---
name: proxiservice-design
description: Use for any visual work in the ProxiService mobile app (colours, fonts, spacing, components, layout, dark mode). Enforces the Atelier design (Terre & Olive) of the team from docs/design/. Use before writing or changing any screen or UI component.
---

# ProxiService design rules ("Atelier")

The design was chosen by the team. Follow it exactly; do not invent a new style. The app is Expo
SDK 58 with Expo Router and TypeScript, opened with **Expo Go**. All code is in `mobile/src/`, and
the `@/` alias points to it.

## Where files go

- Screens are files in `mobile/src/app/`. **Every file there is a route**, and route groups
  (`(client)`, `(provider)`, `(admin)`, `(auth)`) do not add anything to the URL: **file names must be
  unique across groups** (`home`, `search`, `bookings`, `profile`, `requests`, `agenda`, `services`,
  `account`, `overview`, `providers`, `reports`, `login`, `register`...).
- Components, helpers and tests go elsewhere: `mobile/src/components/ui/` (the shared kit),
  `mobile/src/components/<area>/` (search, map, bookings, chatbot, reviews, admin, navigation...),
  `mobile/src/lib/` (theme, motion, api, auth), tests in `mobile/src/__tests__/`. Never
  `mobile/src/features/`.
- **Look before you import**: some folders are still planned (`mobile/src/lib/api.ts`,
  `mobile/src/i18n/`). Reuse what exists; do not duplicate it.

## Sources of truth (read them first)

1. `docs/design/design-system.md`: tokens, type scale, patterns, motion, contrast.
2. `docs/design/tokens.json`: the same values, machine-readable.
3. `docs/design/screens/*.png`: the reference screens (2x). Open the one for the screen you are building.
4. `docs/design/prototype/index.html`: the clickable prototype; its CSS has the exact sizes.
5. In code: `mobile/src/lib/theme.ts` (built from tokens.json) and the UI kit in `mobile/src/components/ui/`
   (preview it in the app: Profil, then "UI kit (dev)").

## Hard rules

- **No hard-coded colours, font names, font sizes, radii or spacing** in screens. Always use `useTheme()`
  tokens. If a value is missing, add it to `tokens.json` + `theme.ts` first and say so.
- **Two fonts only:** Bricolage Grotesque (headings, numbers, prices) and Manrope (everything else).
- **Palette:** olive `primary`, deep olive `primaryDeep`, terracotta `accent`, sand `background`, cream
  `surface`, ink `text`.
- **The orange touch:** terracotta (`accent`, `#B5562F`) is for the one action that moves the user forward
  on the screen (Commencer, Trouver un artisan, Confirmer, the assistant button), as a **fill**, or for text
  of 24 px or larger. Never more than one terracotta button per screen, never large terracotta areas. Every
  other main button is olive. Small accents are allowed: the selected slot, the progress bar, the pin.
- **Terracotta text and links** (prices, "Tout voir", small labels) always use `accentText` (`#9C4524` light,
  `#E08A63` dark), never `accent`.
- **Trade and "Nouveau" badges** use `accentSoft` as background and `onAccentSoft` as text, always with a word.
- **Button labels:** `onPrimary` on olive and `onAccent` on terracotta: `#FFFFFF` in light mode, `#171A10`
  (dark ink) in dark mode. Never white on the dark-mode buttons.
- **Secondary text** is `textMuted` (`#6F6257` light, `#A9A391` dark). Do not put `textMuted` text on `surfaceAlt`.
- **Errors** use the `error` token (`#B3261E` light, `#F28B82` dark) for the message, its alert icon and the
  1.5 px field border, always together. `status.critical` is only for badges.
- **No all-caps labels** (only the spaced logo). No emoji in the UI. Sentence case everywhere.
- **Build from the UI kit** (`Screen`, `Button`, `TextField`, `Select`, `Card`, `Badge`, `Avatar`, `StatRow`,
  `StatTile`, `SegmentedControl`, `Chip`, `PressableCard`, `ListRow`, `Sheet`, `Toast`). Add a new component to the kit only if it will be
  reused; otherwise compose.
- **Icons:** Feather from `@expo/vector-icons`, size 22.
- **Touch targets** at least 48 × 48 (the project minimum is 44 pt). Page side padding 22.
- **A tappable card or row must look tappable.** Use `PressableCard` (a card that opens something) or `ListRow`
  (a line of a list or settings screen) from the UI kit; never a bare `Card onPress` or a `Pressable` with
  text. They give: a **chevron at the end** (it flips to point left in Arabic), a **pressed state** (scale for
  the card, a `surfaceAlt` background for the row), `accessibilityRole="button"`, a required
  `accessibilityLabel`, an `accessibilityHint` when the label alone does not say what happens, and a height of
  **at least 44 pt**. A card or row that does nothing has **no chevron** and no press state: do not make a
  non-tappable thing look tappable. Hide the chevron (`showChevron={false}`) only when something else already
  shows the tap (a button inside the card).
- **Photos** use `expo-image` with a placeholder colour from `surfaceAlt` (see `proxiservice-media`).

## Tappable rules

Decide for every card, row, text and icon: **can the user tap it, or is it only information?** The look must
say it.

| It is | It must have | It must NOT have |
|---|---|---|
| **Tappable** (opens or does something) | A **chevron** at the end (flips to the left in Arabic) **or** an **action label** ("Réserver", "Marquer comme vu"), AND a **pressed state** (scale or `surfaceAlt` background, never only a change of opacity), a `button` role, an `accessibilityLabel` and, when needed, an `accessibilityHint`, and at least 44 pt of height | Looking like plain information |
| **Information only** (a stat, a summary, a read-only card) | Text and icons only | **No chevron, no shadow, no pressed state**, no button role. A card that does nothing is a flat `Card`, never lifted |
| **A link** (inside a sentence or alone: "Tout voir", "Mot de passe oublié") | Looks like a link: `accentText` colour **and** an underline or a trailing arrow/chevron, role `link`, same 44 pt target | Plain body colour with nothing else, or the look of a button |

Use `PressableCard` and `ListRow` for the first row of the table, a flat `Card` or a `ListRow` without
`onPress` for the second, and `accentText` with an underline for the third. Colour alone is never the signal:
the chevron or the label is. When a card holds its own button (an action label inside), hide the chevron
(`showChevron={false}`): the button already says it is tappable.

## Patterns to reuse

| Pattern | Use it for |
|---|---|
| Hero (video or photo + gradient + headline bottom-left) | welcome, home, provider |
| Content sheet (sand panel, 28 top radius, overlaps hero by 28): `Screen` with a `hero` | any screen after a hero |
| Floating tab bar (`FloatingTabBar`, `RoleTabs`) | the main tabs per role |
| Rail (horizontal snap list, 22 left padding, 12 gap) | categories, editorial cards, reviews |
| Sticky bottom action (price left, primary button right) | provider, booking |
| Bottom sheet (`Sheet`), no bounce | booking, filters, confirmations, `Select` |
| Stats row (3 columns, hairline dividers, Bricolage numbers) | provider, admin overview |

## Decisions from the design owner (M4)

- **Floating tab bar.** Light mode: dark glass `rgba(36,28,23,.86)` + blur 20, inactive icons `#B9B79F`, cream
  active pill with ink icon and label. Dark mode: **solid terracotta `#D0714A`** (opacity 1, no blur),
  inactive icons `#171A10`, active pill `#171A10` with `#F1EADF` icon and label. This dark-mode bar is the
  **only exception to the orange-touch rule** (it is navigation, not an action). Colours come from
  `theme.tabBar.light` / `theme.tabBar.dark`; do not copy them elsewhere.
- **Sheets never bounce.** `Sheet` and the `Select` sheet slide with `withTiming`: 380 ms to open, 260 ms to
  close, `ease`. Springs are only for small sliding pills (see `proxiservice-motion`).
- **SegmentedControl:** track `surfaceAlt`; the selected pill is `surface` in light mode and `line`
  (`#3A3F2C`, lighter than the track) in dark mode.
- **Status-bar band.** `Screen` covers the top safe-area inset with a sand band (blur, opaque on Android)
  so scrolled content never runs under the clock. With a hero, the hero stays under the status bar until it
  has scrolled away.
- **Always-dark surfaces** (the toast, the alert `StatTile`) use fixed tokens that do not flip with the mode.

## Every screen must

- **Support light and dark mode** (`userInterfaceStyle` is `automatic`). Check both.
- **Support French, Arabic and English** (see `proxiservice-a11y-i18n`). Arabic is right to left: use
  start/end instead of left/right.
- Be **accessible**: every touchable has an `accessibilityLabel` and `accessibilityRole`, and a touch target
  of at least 48 × 48. Do not use colour alone to show a state.
- Respect **safe areas** (`react-native-safe-area-context`) and be **keyboard aware**.
- Show loading, empty and error states, not only the happy path (see `proxiservice-screen`).
- Get data only through the API client `mobile/src/lib/api.ts` (fetch with a Bearer token from
  `expo-secure-store`). If it does not exist yet, ask before writing your own fetch.

## Libraries

Only libraries that work in **Expo Go**: for example `react-native-maps`, `expo-location`,
`expo-image-picker`, `expo-secure-store`, local `expo-notifications`, Reanimated, `expo-haptics`. Check the
Expo docs, install with `npx expo install <package>`, and **ask the user before adding any package**. No
native module that needs a development build.

## Before you say a screen is done

- Compare it side by side with its PNG in `docs/design/screens/` (layout, spacing, type sizes, colours).
- Check light and dark mode, a small phone (360 wide) and a large one.
- Run the `proxiservice-ui-review` checklist, then `npx expo lint`, `npx tsc --noEmit`, `npm test`,
  `npx expo-doctor`. Test logic you add in `mobile/src/__tests__/`.
- `npx expo start`, tell the user exactly what to open in Expo Go and what they should see (light, dark,
  Arabic), and **wait for their confirmation** before the commit.
