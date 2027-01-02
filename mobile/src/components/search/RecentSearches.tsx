import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';

import { ListRow } from '@/components/ui';
import { minTouchTarget, useTheme } from '@/lib/theme';

import type { ScreenStrings } from './screen-strings';

// The last searches, under the empty search field. Tap one to search it again; "Effacer" removes
// them all. Nothing is shown when there are none.
export function RecentSearches({
  items,
  text,
  onSelect,
  onClear,
}: Readonly<{
  items: readonly string[];
  text: ScreenStrings;
  onSelect: (search: string) => void;
  onClear: () => void;
}>) {
  const { colors, typography, search } = useTheme();
  const { screen } = search;
  if (items.length === 0) return null;

  return (
    <View style={{ marginTop: screen.toggleMarginTop }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
          accessibilityRole="header"
          style={[
            typography.bodyStrong,
            { fontSize: screen.countFontSize, color: colors.textMuted },
          ]}
        >
          {text.recentTitle}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.recentClearLabel}
          onPress={onClear}
          style={{ minHeight: minTouchTarget, minWidth: minTouchTarget, justifyContent: 'center' }}
        >
          <Text style={[typography.bodyStrong, { color: colors.accentText }]}>
            {text.recentClear}
          </Text>
        </Pressable>
      </View>
      {items.map((item) => (
        <ListRow
          key={item}
          title={item}
          leading={<Feather name="clock" size={screen.iconSize} color={colors.textMuted} />}
          accessibilityHint={text.recentHint}
          onPress={() => onSelect(item)}
        />
      ))}
    </View>
  );
}
