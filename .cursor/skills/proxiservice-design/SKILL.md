---
name: proxiservice-design
description: Rules for building ProxiService mobile screens and UI components (Expo Router, theme tokens, light and dark, French/Arabic/English with RTL, accessibility, safe areas, keyboard, Expo Go libraries). Use when creating or changing anything under mobile/src, including screens, shared components and styles.
---

# Mobile screens and UI

The app is Expo SDK 58 with Expo Router and TypeScript, opened with **Expo Go**. All code is in
`mobile/src/`, and the `@/` alias points to it.

## Where files go

- Screens are files in `mobile/src/app/`. **Every file there is a route.** Put components, helpers
  and tests elsewhere: `mobile/src/components/ui/` (shared kit: Button, TextField, Card, Badge,
  Sheet, Toast, Skeleton...), `mobile/src/components/<area>/` (search, map, bookings, chatbot,
  reviews, admin...), `mobile/src/lib/`, and tests in `mobile/src/__tests__/`.
- Planned route groups: `(auth)/`, `(client)/`, `(provider)/`, `(admin)/`, `provider/[id]`,
  `booking/`, `chat/`.
- Many of these folders do not exist yet. **Look before you import** (`mobile/src/lib/theme.ts`, the
  UI kit and `mobile/src/i18n/` are built in later tasks). Reuse what exists; do not duplicate it.

## Design source

- The wireframes are in `docs/design/` (the README there describes each screen). Build from them. If
  the folder is not on your branch yet, ask the user for the screen instead of inventing one.
- Colours, spacing, radius and typography come from the **theme tokens** in
  `mobile/src/lib/theme.ts` (light and dark). Never hard-code a colour, font size or spacing value in
  a screen. Icons come from `@expo/vector-icons`.

## Every screen must

- **Support light and dark mode** (`userInterfaceStyle` is `automatic`). Check both.
- **Support French, Arabic and English.** All text goes through i18n (`i18next`, `expo-localization`,
  `fr.json`, `ar.json`, `en.json`), with no hard-coded strings. **Arabic is right-to-left:** use
  start/end instead of left/right, and check the layout mirrors correctly.
- Be **accessible**: every touchable has an `accessibilityLabel` and `accessibilityRole`, and a
  touch target of at least **44 x 44 pt**. Do not use colour alone to show a state.
- Respect **safe areas** (`react-native-safe-area-context`) and be **keyboard aware** (forms must
  stay visible while typing).
- Show loading, empty and error states, not only the happy path.
- Get data only through the API client `mobile/src/lib/api.ts` (fetch with a Bearer token from
  `expo-secure-store`). It is planned: if it does not exist yet, ask before writing your own fetch.

## Libraries

Only libraries that work in **Expo Go**: for example `react-native-maps`, `expo-location`,
`expo-image-picker`, `expo-secure-store`, local `expo-notifications`, Reanimated, `expo-haptics`.
Check the Expo docs, install with `npx expo install <package>`, and **ask the user before adding any
package**. No native module that needs a development build.

## Check and show

1. `npx expo lint`, `npx tsc --noEmit`, `npm test`, `npx expo-doctor`.
2. `npx expo start` and tell the user exactly what to open in Expo Go and what they should see: in
   light mode, in dark mode, and in Arabic. **Wait for their confirmation** before the commit.
3. Test logic you add (formatting, mapping, validation) in `mobile/src/__tests__/`. TypeScript 6
   needs `"types": ["jest"]` in `tsconfig.json` (already set).
