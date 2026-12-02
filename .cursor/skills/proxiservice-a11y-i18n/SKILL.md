---
name: proxiservice-a11y-i18n
description: Use for any user-facing text, form, list or button in the ProxiService app. Covers French / Arabic (RTL) / English translations, Tunisian formats (DT, +216, dates) and accessibility (screen readers, contrast, touch targets, reduce motion).
---

# Languages and accessibility

## Languages (fr default, ar, en)

- Every visible string goes through i18n: `t('provider.book')`. Keys in `mobile/src/i18n/{fr,ar,en}.json` (planned: check it exists), grouped by screen. French is written first and is the reference.
- Add the key to all three files in the same commit. If you can't translate to Arabic, copy the French and add the key to `docs/i18n-todo.md` (create it if missing).
- Tone: polite "vous", short sentences, plain words. Buttons say what happens ("Confirmer la réservation", not "OK").
- **Arabic = right to left.** Use `start/end` (`paddingStart`, `marginEnd`, `textAlign: 'auto'`), never `left/right` for layout. Mirror directional icons (back arrow, chevrons) with `I18nManager.isRTL`. Do not mirror the logo, photos, media controls or numbers.
- The chatbot accepts derja and Arabic input: never block non-Latin text in inputs.
- Until i18n lands, the UI kit takes its texts as props (close label, show/hide password): pass translated strings, do not rely on the French defaults.

## Tunisian formats

| What | Format |
|---|---|
| Money | `45 DT` (fr), `45 د.ت` (ar); prices with decimals use 3 digits (`12,500 DT`) |
| Phone | display `+216 22 123 456`; accept `22123456` or `+21622123456` (M6 rule) |
| Dates | `Intl.DateTimeFormat(locale)`: `mer. 2 déc.`, 24 h times `09:30` |
| Distance | `1,9 km` (fr comma decimal) |

## Accessibility

- Every touchable has `accessibilityRole` and an `accessibilityLabel` when it has no text (icon buttons: "Retour", "Enregistrer", "Appeler").
- Selected states: `accessibilityState={{ selected: true }}` for chips, slots, tabs, days.
- Touch targets at least **48 × 48** (the project minimum is 44 pt). Use `hitSlop` for small icons.
- **Contrast AA** (the tokens are measured in `docs/design/design-system.md`):
  - Body text on sand/cream uses `text` or `textMuted` (`#6F6257` in light mode). Never `textMuted` on `surfaceAlt`.
  - Small terracotta text and links use `accentText` (`#9C4524` light, `#E08A63` dark), never `accent` (`#B5562F`), which is for fills and text of 24 px or larger.
  - Labels on olive buttons use `onPrimary` and on terracotta buttons `onAccent`: white in light mode, dark ink `#171A10` in dark mode.
  - Trade badges use `onAccentSoft` on `accentSoft`, with a word.
  - Errors use the `error` token with an alert icon and a message, never the colour alone.
  - White text only on olive, deep olive, terracotta or dark photo gradients.
- Support font scaling up to 1.3 without clipping (no fixed heights on text containers).
- Errors are announced: `AccessibilityInfo.announceForAccessibility(message)` after a failed submit (the UI kit `Toast` and `TextField` errors already do it for themselves).
- Respect reduce motion (see `proxiservice-motion`).
- Test once per screen with TalkBack (Android) or VoiceOver (iPhone): you can reach and understand every action.
