import { ScrollView, Text, View } from 'react-native';

import { Chip } from '@/components/ui';
import { useTheme } from '@/lib/theme';

import { pickSort, SORT_KEYS, type SearchFilters } from './filters';
import type { ScreenStrings } from './screen-strings';

// The sort row of the search (R26): "Meilleur choix" (the smart ranking of the server), "Le plus
// proche", "Mieux notés", "Moins cher". One at a time; tapping the chosen one again goes back to the
// order of the server (the nearest first with a place, otherwise the best rated).
export function SortRow({
  filters,
  text,
  onChange,
}: Readonly<{
  filters: SearchFilters;
  text: ScreenStrings;
  onChange: (next: SearchFilters) => void;
}>) {
  const { colors, typography, spacing, search } = useTheme();

  return (
    <View style={{ marginTop: search.screen.chipsMarginTop, gap: search.screen.chipsGap }}>
      <Text accessibilityRole="header" style={[typography.small, { color: colors.textMuted }]}>
        {text.sortTitle}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={text.sortTitle}
        style={{ marginHorizontal: -spacing.page }}
        contentContainerStyle={{ paddingHorizontal: spacing.page, gap: search.screen.chipsGap }}
      >
        {SORT_KEYS.map((key) => (
          <Chip
            key={key}
            label={text.sortLabels[key]}
            selected={filters.sort === key}
            onPress={() => onChange(pickSort(filters, key))}
          />
        ))}
      </ScrollView>
    </View>
  );
}
