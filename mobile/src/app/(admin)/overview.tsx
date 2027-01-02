import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HistoryLink } from '@/components/admin/HistoryLink';
import { PeriodOverview } from '@/components/admin/PeriodOverview';
import { StatsTiles } from '@/components/admin/StatsTiles';
import { useAdminStats } from '@/components/admin/useAdminStats';
import { AccountSection } from '@/components/auth/AccountSection';
import { ErrorState, LoadingState, Screen, SegmentedControl } from '@/components/ui';
import { STATS_PERIODS, type StatsPeriod } from '@/lib/admin-stats';
import { useTheme } from '@/lib/theme';

// Résumé tab of an admin (docs/design/screens/18-admin-overview.png, skill proxiservice-charts): a period
// switch (7 jours / 30 jours / 12 mois) at the top, then the tiles of that period (a tile with a list
// opens it), the bookings of the period as bars (per day, per week or per month), the top 5 trades and
// the top 5 delegations, then the figures since the start (the tiles of #121), the link to the history of
// the admin actions and the logout. Everything comes from GET /api/admin/stats?period=..., reloaded
// quietly when the tab gets focus again and on a pull to refresh.
export default function OverviewScreen() {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<StatsPeriod>('7d');
  const stats = useAdminStats(period);
  const { state } = stats;

  // The answer of the period that is chosen: until the new one is there, the old numbers are not shown.
  const current =
    state.status === 'ready' && state.data.period?.period === period ? state.data.period : null;

  return (
    <Screen
      testID="admin-overview"
      tabBar
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={stats.refreshing}
          onRefresh={() => void stats.refresh()}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <AccountSection title={t('admin.summary')}>
        <View style={{ gap: spacing.md }}>
          <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
            {t('admin.overview.statsTitle')}
          </Text>
          <SegmentedControl
            options={STATS_PERIODS.map((value) => ({
              value,
              label: t(`admin.stats.periods.${value}`),
            }))}
            value={period}
            onChange={setPeriod}
            accessibilityLabel={t('admin.stats.periodLabel')}
          />
          {state.status === 'error' ? <ErrorState code={state.code} onRetry={stats.retry} /> : null}
          {state.status !== 'error' && current === null ? (
            <LoadingState variant="skeleton" rows={3} label={t('admin.overview.loading')} />
          ) : null}
          {current ? <PeriodOverview stats={current} /> : null}

          {state.status === 'ready' ? (
            <View style={{ gap: spacing.md }}>
              <Text
                accessibilityRole="header"
                style={[typography.bodyStrong, { color: colors.text }]}
              >
                {t('admin.stats.allTime')}
              </Text>
              <StatsTiles stats={state.data} />
            </View>
          ) : null}
        </View>
      </AccountSection>
      <HistoryLink />
    </Screen>
  );
}
