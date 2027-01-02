import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { RankedBars } from '@/components/charts/RankedBars';
import { WeeklyBars } from '@/components/charts/WeeklyBars';
import { Card, EmptyState } from '@/components/ui';
import {
  pointLabel,
  pointName,
  rankedRows,
  seriesPoints,
  tradeName,
  type PeriodStats,
} from '@/lib/admin-stats';
import { currentLanguage, formatNumber } from '@/lib/format';
import { useTheme } from '@/lib/theme';

import { PeriodTiles } from './PeriodTiles';

// The numbers of one period on the Résumé tab: the dates of the period, its tiles, the bookings as bars
// (per day for 7 days, per week for 30 days, per month for 12 months) and the top 5 trades and
// areas of the providers. Every chart has a spoken summary or a sentence per row.
export function PeriodOverview({ stats }: Readonly<{ stats: PeriodStats }>) {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const language = currentLanguage();

  const bookingsText = (count: number) =>
    t('admin.overview.chart.bookings', { count, value: formatNumber(count, language) });
  const short = (value: number) => formatNumber(value, language);
  const chartTitle = t(`admin.stats.chart.${stats.unit}`);

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[typography.small, { color: colors.textMuted }]}>
        {t('admin.stats.range', {
          from: pointName(stats.from, 'day', language),
          to: pointName(stats.to, 'day', language),
        })}
      </Text>
      <PeriodTiles stats={stats} />
      {stats.bookings.total > 0 ? (
        <Card>
          <WeeklyBars
            title={chartTitle}
            weeks={seriesPoints(stats)}
            label={(start) => pointLabel(start, stats.unit, language)}
            name={(start) => pointName(start, stats.unit, language)}
          />
        </Card>
      ) : (
        <EmptyState icon="bar-chart-2" title={chartTitle} message={t('admin.stats.chart.empty')} />
      )}
      <Card>
        <RankedBars
          title={t('admin.stats.topTrades')}
          rows={rankedRows(
            stats.topTrades,
            (trade) => trade.slug,
            (trade) => tradeName(trade, language),
            (trade) => trade.bookings,
          )}
          valueText={bookingsText}
          formatValue={short}
          emptyText={t('admin.stats.rankingEmpty')}
        />
      </Card>
      <Card>
        <RankedBars
          title={t('admin.stats.topAreas')}
          rows={rankedRows(
            stats.topAreas,
            // Two areas of the same name in two governorates are two rows.
            (item) => `${item.governorate ?? ''}|${item.area}`,
            (item) => item.area,
            (item) => item.bookings,
          )}
          valueText={bookingsText}
          formatValue={short}
          emptyText={t('admin.stats.rankingEmpty')}
        />
      </Card>
    </View>
  );
}
