import { Text, View } from 'react-native';

import type { RankedRow } from '@/lib/admin-stats';
import { useTheme } from '@/lib/theme';

const BAR_HEIGHT = 12;
const BAR_RADIUS = 4;
const VALUE_WIDTH = 36;

// A ranking as horizontal bars, largest first (skill proxiservice-charts: compare categories): the name,
// then a 12 px bar in the olive `primary` of the theme and the value written at its end. One series, one
// colour, no legend. Each row is read as one sentence ("Plomberie, 3 réservations"). The bars start at
// the start side, so they grow to the left in Arabic.
export function RankedBars({
  title,
  rows,
  valueText,
  formatValue,
  emptyText,
}: Readonly<{
  title: string;
  rows: readonly RankedRow[];
  // The value read by screen readers ("3 réservations").
  valueText: (value: number) => string;
  // The number written at the end of the bar ("3"): short, so every bar has the same room.
  formatValue: (value: number) => string;
  emptyText: string;
}>) {
  const { colors, typography, spacing } = useTheme();

  return (
    <View style={{ gap: spacing.md }}>
      <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
        {title}
      </Text>
      {rows.length === 0 ? (
        <Text style={[typography.small, { color: colors.textMuted }]}>{emptyText}</Text>
      ) : (
        rows.map((row, index) => (
          <View
            key={row.key}
            accessible
            accessibilityLabel={`${index + 1}. ${row.label}, ${valueText(row.value)}`}
            style={{ gap: spacing.xs }}
          >
            <Text numberOfLines={1} style={[typography.small, { color: colors.text }]}>
              {row.label}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, flexDirection: 'row' }}>
                <View
                  style={{
                    width: `${Math.max(row.share * 100, row.value > 0 ? 2 : 0)}%`,
                    height: BAR_HEIGHT,
                    backgroundColor: colors.primary,
                    borderTopEndRadius: BAR_RADIUS,
                    borderBottomEndRadius: BAR_RADIUS,
                  }}
                />
              </View>
              <Text
                style={[
                  typography.small,
                  { width: VALUE_WIDTH, textAlign: 'right', color: colors.textMuted },
                ]}
              >
                {formatValue(row.value)}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}
