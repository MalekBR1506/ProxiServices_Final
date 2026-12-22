---
name: proxiservice-motion
description: Use when adding animations or transitions to the ProxiService app (Reanimated, shared elements, bottom sheets, parallax, counters). Gives the exact curves, durations and ready patterns, and how to respect reduce motion.
---

# ProxiService motion

Motion is calm and purposeful: it shows where something came from or what changed. One orchestrated moment per screen, not effects everywhere.

## Tokens (from docs/design/design-system.md, section 6)

They are already in `mobile/src/lib/motion.ts`; import them, never copy the numbers:

```ts
import { Easing } from 'react-native-reanimated';
export const ease = Easing.bezier(0.22, 0.8, 0.2, 1);
// Small sliding things only. overshootClamping: nothing visibly passes its target.
export const spring = { damping: 18, stiffness: 180, overshootClamping: true } as const;
export const dur = { fast: 250, base: 400, slow: 750, hero: 900, sheetOpen: 380, sheetClose: 260 } as const;
export function useReduceMotion(): boolean; // true when the phone has "reduce motion" on
```

Use only these. No `Easing.linear` except for spinners and progress bars.

## Springs and sheets (design-owner decision, M4)

- **Bottom sheets never bounce.** `Sheet` and the `Select` sheet use
  `withTiming(0, { duration: dur.sheetOpen, easing: ease })` to open and `dur.sheetClose` (260 ms) with the
  same `ease` to close. A short drag that does not close it slides back the same way. No `withSpring` on a
  sheet.
- **`spring` is only for small sliding things:** the segmented pill, the day marker, the tab bar pill, the
  selected slot, and press scale. It always has `overshootClamping: true`.

## Patterns

| Pattern | How |
|---|---|
| Screen enter | fade 0 → 1 + translateY 24 → 0, `withTiming(…, { duration: dur.base, easing: ease })` |
| Staggered reveal | same, each item delayed 70 ms (`withDelay(i * 70, …)`), max 6 items |
| Headline line reveal | each line in an `overflow: hidden` view, text translateY 100% → 0, 90 ms apart |
| Shared element (card → provider) | Reanimated `sharedTransitionTag` on the card image and the provider header image, duration `dur.slow` with `ease`. Fallback if unsupported: measure the card, animate an absolute overlay image to the header frame |
| Bottom sheet | `Sheet` from the UI kit: translateY from screen height → 0 with `withTiming` (`dur.sheetOpen`, `ease`), backdrop opacity 0 → 1 + `expo-blur` intensity 10. No spring |
| Sliding selector (segmented, day marker) | an absolute pill whose `translateX` (and `width` if items differ) follows the selected item with `withSpring(value, spring)` |
| Parallax hero | `useAnimatedScrollHandler`; hero `translateY = scrollY * 0.35`, `scale = 1 + scrollY / 2400` |
| Tab bar hide | `useTabBarScroll()` from `mobile/src/components/navigation/tab-bar-scroll`: spread its result on the ScrollView / FlatList (or use `<Screen tabBar>`); the bar slides down on scroll down and back on scroll up (`dur.base`, `ease`) |
| Count up | `useDerivedValue` from 0 to the value over 1200 ms with ease-out, formatted per locale; run once when visible |
| Button → loading | `Button loading`: width animates to its height (circle) with `dur.base`, label crossfades to the spinner |
| Success reveal | circular mask (`react-native-svg` circle radius 0 → screen diagonal) from the button centre, `dur.hero`; then the check path draws (strokeDashoffset). `react-native-svg` is not installed yet: ask before installing |
| Press feedback | scale 0.97 on press in, back on press out, with `spring` (the UI kit `Button` and pressable `Card` already do it) |

## Rules

- Animate only `transform` and `opacity` (and SVG props). Never animate `width/height/top/left` of large views on the JS thread.
- All animation code in worklets (Reanimated); no `Animated` from react-native.
- Read and write shared values with `.get()` / `.set()` (the React Compiler lint rule requires it).
- **Screen transitions and haptics (M18):** every Stack uses `useStackScreenOptions()` from `@/lib/transitions` (a short fade of `dur.fast`, none with reduce motion); never set `animation` by hand in a layout. Tabs change instantly (`TAB_ANIMATION`). Haptics go through `haptic('selection' | 'success' | 'error')` from `@/lib/haptics`: light only, never `Heavy`, never on every press, always safe to call.
- **Reduce motion:** `const reduce = useReduceMotion()` (from `@/lib/motion`). When true: no parallax, no auto-playing videos, no stagger, and transitions become instant (duration 0) or a 150 ms fade.
- Videos and long animations pause when the screen is not focused (`useIsFocused`).
- Keep 60 fps on a mid-range Android: test in Expo Go with the performance monitor.
