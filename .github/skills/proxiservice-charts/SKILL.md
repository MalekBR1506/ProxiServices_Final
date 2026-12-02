---
name: proxiservice-charts
description: Use when adding any chart, stat tile or KPI to the ProxiService app (admin overview, provider earnings, ratings). Picks the right form, keeps colours accessible with the Atelier palette, and specifies marks, labels and touch tooltips.
---

# Charts and numbers

Reference: `docs/design/screens/18-admin-overview.png` (stat tiles, weekly bars, bars by trade).

## 1. Pick the form first

| Job | Form |
|---|---|
| One headline number | `StatTile` from the UI kit: Bricolage 800 number, a label, and a delta line ("+12 % ce mois"). Not a chart |
| Three small numbers side by side | `StatRow` from the UI kit |
| Change over time (weeks, months) | vertical bars (≤ 12 periods) or a line (more points) |
| Compare categories (trades, cities) | horizontal bars sorted largest first, value written at the end |
| Part of a whole | horizontal bars with percentages (no pie or donut) |
| Two measures of different size | two separate charts, never two y-axes |

## 2. Colour

- **One series = one colour: `primary` (olive).** The chart title names the series, so no legend is needed.
- Highlight one bar (the selected or current one) by dimming the others to 45 % opacity, not by switching to another hue.
- **Never use olive vs terracotta to tell two series apart.** They are almost identical for people with red-green colour blindness (measured ΔE 1.2). If you truly need 2 series, use olive and deep olive with direct labels on each, or two small charts.
- Status (good / warning / critical) only with an icon + a word: `#335220` on `#DFEBD3`, `#7A4E0B` on `#F6E7CC`, `#8C1D18` on `#F6DEDB`. Never reuse status colours for data series.
- Text (axis, values, labels) uses `text` / `textMuted`, never the series colour. Small terracotta text, if any, is `accentText`.

## 3. Marks and anatomy

- Bars: 4 px rounded data-end, square at the baseline, ≥ 10 px gap between bars; horizontal bars 12 px thick.
- Lines: 2 px; points ≥ 8 px only where they mean something.
- Grid: 3 or 4 light horizontal lines (`line` colour), y labels on the left in Manrope 10 `textMuted`. No chart border, no x grid.
- Label every other x tick when crowded; always label the last one.
- Values: write them at the end of horizontal bars; on vertical bars only in the tooltip.
- Numbers formatted per locale: `1 240`, `4,8`, `63 réservations`.
- Grow-in animation once (scale from the baseline, 70 ms stagger, `ease`), not on every re-render; none with reduce motion.

## 4. Interaction (touch first)

- Tap a bar → tooltip above it: bold value + period ("63 réservations / semaine du 28 nov."). The hit area is the full column, not just the bar.
- Keep the tooltip inside the card (clamp at both edges).
- Period filter (7 jours / 30 jours / 12 mois) as a `SegmentedControl` above the charts, applied to all charts of the screen.

## 5. Accessibility

- The chart container has `accessibilityRole="image"` and a label summarising it ("Réservations par semaine, de 38 à 63, en hausse").
- Offer the same data as a list or table (a "Voir les chiffres" toggle) for screen readers.
- Contrast: olive bars on cream pass 3:1; keep it that way in dark mode (use the dark `primary`).

## 6. Libraries

`react-native-svg` and `victory-native` are **not installed**. Both would be new packages: **ask before
installing** (`npx expo install react-native-svg` is Expo Go compatible; check `victory-native` before
proposing it). Use `react-native-svg` directly (a few rects and paths) unless a chart gets complex. Keep the
chart code in `mobile/src/components/charts/`.
