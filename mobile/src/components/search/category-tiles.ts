import { categoryName, type Category } from '@/components/home/trades';
import type { AppLocale } from '@/lib/locale';

// The big category picker at the top of the search (R26): "Toutes" first, then one tile per trade,
// in the order of GET /api/categories.

// The icon of "Toutes", and of a trade whose icon the phone does not know.
export const ALL_TILE_ICON = 'apps';

export type CategoryTile = Readonly<{
  // The slug sent to the search, or null for "Toutes".
  slug: string | null;
  label: string;
  // An Ionicons name, or null: the tile then shows only its name.
  icon: string | null;
  selected: boolean;
}>;

// `hasIcon` says if the icon set knows a name (Ionicons.glyphMap in the app), so a bad name in the
// database never draws an empty square.
export function categoryTiles(
  categories: readonly Category[] | null,
  selected: string | null,
  locale: AppLocale,
  allLabel: string,
  hasIcon: (name: string) => boolean,
): CategoryTile[] {
  const list = categories ?? [];
  // A category from the Home rail that the list does not hold any more counts as "Toutes".
  const known = selected !== null && list.some((category) => category.slug === selected);
  const tiles: CategoryTile[] = [
    { slug: null, label: allLabel, icon: ALL_TILE_ICON, selected: !known },
  ];
  for (const category of list) {
    tiles.push({
      slug: category.slug,
      label: categoryName(category, locale),
      icon: typeof category.icon === 'string' && hasIcon(category.icon) ? category.icon : null,
      selected: category.slug === selected,
    });
  }
  return tiles;
}

// A tap: the trade, or back to "Toutes" when the chosen trade is tapped again.
export function pickTile(current: string | null, slug: string | null): string | null {
  if (slug === null || slug === current) return null;
  return slug;
}
