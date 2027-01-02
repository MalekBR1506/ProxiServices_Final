import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { Category } from '@/components/home/trades';
import type { AppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { categoryTiles, pickTile } from './category-tiles';
import type { ScreenStrings } from './screen-strings';

// The size of a tile: well over the 44 point minimum, with room for two lines of name.
const TILE_WIDTH = Math.max(minTouchTarget, 92);
const TILE_HEIGHT = Math.max(minTouchTarget, 92);
const ICON_SIZE = 28;

const hasIcon = (name: string) => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, name);

// The big category picker at the top of the search (R26): large tiles with the trade icon, "Toutes"
// first. The row scrolls sideways (and starts on the right in Arabic).
export function CategoryPicker({
  categories,
  selected,
  locale,
  text,
  onChange,
}: Readonly<{
  categories: readonly Category[] | null;
  selected: string | null;
  locale: AppLocale;
  text: ScreenStrings;
  onChange: (slug: string | null) => void;
}>) {
  const { colors, typography, radius, spacing, isDark } = useTheme();
  const tiles = categoryTiles(categories, selected, locale, text.categories.all, hasIcon);

  return (
    <View accessibilityRole="tablist" accessibilityLabel={text.categories.label}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
      >
        {tiles.map((tile) => {
          const background = tile.selected
            ? isDark
              ? colors.primary
              : colors.primaryDeep
            : colors.surface;
          const foreground = tile.selected
            ? isDark
              ? colors.onPrimary
              : colors.surface
            : colors.text;
          return (
            <Pressable
              key={tile.slug ?? 'all'}
              accessibilityRole="tab"
              accessibilityLabel={tile.label}
              accessibilityState={{ selected: tile.selected }}
              onPress={() => onChange(pickTile(selected, tile.slug))}
              style={({ pressed }) => ({
                width: TILE_WIDTH,
                minHeight: TILE_HEIGHT,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.xs,
                padding: spacing.sm,
                borderRadius: radius.icon,
                borderWidth: 1,
                borderColor: tile.selected ? background : colors.line,
                backgroundColor: background,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              {tile.icon === null ? null : (
                <Ionicons
                  name={tile.icon as keyof typeof Ionicons.glyphMap}
                  size={ICON_SIZE}
                  color={tile.selected ? foreground : colors.primary}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                />
              )}
              <Text
                numberOfLines={2}
                style={[typography.small, { color: foreground, textAlign: 'center' }]}
              >
                {tile.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
