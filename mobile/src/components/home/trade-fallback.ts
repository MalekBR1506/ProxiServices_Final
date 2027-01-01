import Ionicons from '@expo/vector-icons/Ionicons';

import type { Colors } from '@/lib/theme';

// What a trade shows when it has no bundled photo (a new slug in the database, see trade-photos.ts): a
// plain colour with the icon of the trade, never an empty dark card.

type IconName = keyof typeof Ionicons.glyphMap;

// The Ionicons name the API sends in `category.icon`, or null when it is missing or not an Ionicons
// name (the card then shows the colour only).
export function tradeIconName(icon: string | null | undefined): IconName | null {
  if (!icon) return null;
  return Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, icon) ? (icon as IconName) : null;
}

// Light: the olive of the theme with a white icon. Dark: that olive is too light under the white
// name and count of the trade card (4.25:1 at the top of a two-line name), so the tile is the dark
// surface and the icon takes the olive. Both pairs keep the icon at 3:1 or more.
export function tradeFallbackColors(
  colors: Pick<Colors, 'primary' | 'onPrimary' | 'surfaceAlt'>,
  isDark: boolean,
): Readonly<{ background: string; icon: string }> {
  return isDark
    ? { background: colors.surfaceAlt, icon: colors.primary }
    : { background: colors.primary, icon: colors.onPrimary };
}
