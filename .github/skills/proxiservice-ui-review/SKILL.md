---
name: proxiservice-ui-review
description: Use before marking any ProxiService UI step or PR as done, and when reviewing a teammate's screen PR. A design QA checklist comparing the screen with docs/design and checking states, motion, languages and accessibility.
---

# UI review checklist

Run it on your own screen before committing, and on a teammate's PR before approving. Report the result as a short list: ✅ ok, ❌ problem (file + line + fix).

## 1. Matches the design

- [ ] Compared with its PNG in `docs/design/screens/`: same layout, order, spacing, type sizes.
- [ ] Only theme tokens: no hex colours, font names or magic numbers in the screen (`grep -nE "#[0-9a-fA-F]{3,6}|fontFamily|fontSize: [0-9]" <file>` should find nothing outside `mobile/src/lib/theme.ts`).
- [ ] Bricolage for headings/numbers, Manrope for the rest; no all-caps labels.
- [ ] Terracotta (`accent`) only on the one forward action button of the screen (and small accents). Terracotta text and links use `accentText`. Trade badges use `accentSoft` + `onAccentSoft` with a word. The only other terracotta is the dark-mode tab bar.
- [ ] Errors use the `error` colour with an alert icon and a message.
- [ ] Built with the UI kit components (`mobile/src/components/ui/`).

## 2. States

- [ ] Loading skeleton, empty state with an action, error with "Réessayer", offline behaviour.
- [ ] Long names, long addresses and 0 / 1 / many items all look right.
- [ ] Small phone (360 wide) and large phone; keyboard does not cover inputs or the submit button.

## 3. Motion

- [ ] Uses `ease` / `spring` / `dur` from `mobile/src/lib/motion.ts`. Sheets slide with `dur.sheetOpen` / `dur.sheetClose` and never bounce; springs only on small pills, with `overshootClamping`.
- [ ] Smooth on a real Android phone in Expo Go.
- [ ] Reduce motion on (`useReduceMotion()`): no parallax, videos paused, simple fades or instant changes.

## 4. Languages

- [ ] No hard-coded strings; keys exist in fr, ar, en.
- [ ] Switch to Arabic: layout mirrors correctly, icons that point a direction are flipped, nothing overlaps.
- [ ] Prices, phones and dates use the Tunisian formats.

## 5. Accessibility

- [ ] Icon buttons have labels; selected states are set; touch targets ≥ 48 × 48 (project minimum 44 pt).
- [ ] Text contrast is AA (see the measured table in `docs/design/design-system.md`); font scaling 1.3 does not clip.
- [ ] Screen reader can reach every action in a sensible order.

## 6. Code

- [ ] Route file in `mobile/src/app/` is thin (file name unique across route groups); logic in a hook under `mobile/src/components/<area>/`, never `src/features/`.
- [ ] `npx expo lint`, `npx tsc --noEmit`, `npm test`, `npx expo-doctor` pass.
- [ ] No console logs, no commented-out code, no secrets, no new package added without asking.

If anything is ❌, fix it (or, when reviewing, request changes with the list) before ticking the step.
