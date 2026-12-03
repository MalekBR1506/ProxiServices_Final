import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/lib/theme';

export type Stat = Readonly<{ value: string; label: string }>;

export type StatRowProps = Readonly<{
  // Three stats (more or fewer also work: the columns share the width).
  stats: readonly Stat[];
  // Smaller numbers (22 instead of 26), as in the admin KPIs.
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// A row of stats between two hairlines with thin dividers (docs/design/screens/04-provider.png):
// big Bricolage number, small muted label under it.
export function StatRow({ stats, compact = false, style, testID }: StatRowProps) {
  const { colors, typography, spacing, statRow } = useTheme();

  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          paddingVertical: compact ? statRow.compactPaddingVertical : statRow.paddingVertical,
          borderTopWidth: statRow.dividerWidth,
          borderBottomWidth: statRow.dividerWidth,
          borderColor: colors.line,
        },
        style,
      ]}
    >
      {stats.map((stat, index) => (
        <View
          key={`${stat.label}-${index}`}
          accessible
          accessibilityLabel={`${stat.value}, ${stat.label}`}
          style={{
            flex: 1,
            paddingStart: index === 0 ? 0 : spacing.lg,
            borderStartWidth: index === 0 ? 0 : statRow.dividerWidth,
            borderStartColor: colors.line,
          }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              typography.number,
              compact ? { fontSize: statRow.compactNumberSize } : null,
              { color: colors.text },
            ]}
          >
            {stat.value}
          </Text>
          <Text
            numberOfLines={2}
            style={[typography.small, { fontSize: statRow.labelFontSize, color: colors.textMuted }]}
          >
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
