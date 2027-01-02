import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import {
  barHeights,
  formatMillimes,
  monthLabel,
  peakIndex,
  type MonthTotals,
} from '@/lib/earnings';
import { useTheme } from '@/lib/theme';

const CHART_HEIGHT = 140;

// Earnings of the last 6 months as vertical bars (docs: proxiservice-charts). One colour (olive); the
// tapped bar is full and the others are dimmed to 45 %; the value of the tapped bar is written above the
// bars (the tooltip), and "Voir les chiffres" gives the same data as a list for screen readers.
export function MonthBars({ months }: Readonly<{ months: readonly MonthTotals[] }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const [chosen, setChosen] = useState<number | null>(null);
  const [asList, setAsList] = useState(false);

  const heights = barHeights(months, CHART_HEIGHT);
  const selected = chosen ?? peakIndex(months);
  const summary = months
    .map((month) => `${monthLabel(month.month)} ${formatMillimes(month.totalMillimes)}`)
    .join(', ');
  const selectedMonth = selected >= 0 ? months[selected] : undefined;

  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {t('activity.chartTitle')}
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        style={[typography.bodyStrong, { color: colors.text, minHeight: 23 }]}
      >
        {selectedMonth
          ? `${monthLabel(selectedMonth.month)} : ${formatMillimes(selectedMonth.totalMillimes)}`
          : ''}
      </Text>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${t('activity.chartTitle')}: ${summary}`}
        style={{
          height: CHART_HEIGHT + 24,
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}
      >
        {months.map((month, index) => (
          <Pressable
            key={month.month}
            accessibilityRole="button"
            accessibilityLabel={`${monthLabel(month.month)}, ${formatMillimes(month.totalMillimes)}`}
            accessibilityState={{ selected: index === selected }}
            onPress={() => setChosen(index)}
            style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}
          >
            <View
              style={{
                width: '100%',
                height: heights[index],
                backgroundColor: colors.primary,
                opacity: index === selected ? 1 : 0.45,
                borderTopStartRadius: 4,
                borderTopEndRadius: 4,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        {months.map((month) => (
          <Text
            key={month.month}
            style={[typography.tiny, { flex: 1, textAlign: 'center', color: colors.textMuted }]}
          >
            {monthLabel(month.month)}
          </Text>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(asList ? 'activity.hideNumbers' : 'activity.showNumbers')}
        onPress={() => setAsList((value) => !value)}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={[typography.bodyStrong, { color: colors.primary }]}>
          {t(asList ? 'activity.hideNumbers' : 'activity.showNumbers')}
        </Text>
      </Pressable>
      {asList
        ? months.map((month) => (
            <Text key={month.month} style={[typography.body, { color: colors.text }]}>
              {`${monthLabel(month.month)} : ${formatMillimes(month.totalMillimes)} (${t('activity.jobsCount', { count: month.jobs })})`}
            </Text>
          ))
        : null}
    </View>
  );
}
