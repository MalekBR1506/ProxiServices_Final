import { useTranslation } from 'react-i18next';
import { RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HistoryLink } from '@/components/admin/HistoryLink';
import { StatsTiles } from '@/components/admin/StatsTiles';
import { useAdminStats } from '@/components/admin/useAdminStats';
import { AccountSection } from '@/components/auth/AccountSection';
import { WeeklyBars } from '@/components/charts/WeeklyBars';
import { Card, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Résumé tab of an admin (docs/design/screens/18-admin-overview.png): the key figures of the platform
// and the bookings of the last 8 weeks (GET /api/admin/stats), the link to the history of the admin actions, and the logout. The figures are
// reloaded quietly when the tab gets focus again and on a pull to refresh.
export default function OverviewScreen() {
  const { t } = useTranslation();
  const { colors, typography, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const stats = useAdminStats();
  const { state } = stats;

  return (
    <Screen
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
          {state.status === 'loading' ? (
            <LoadingState variant="skeleton" rows={2} label={t('admin.overview.loading')} />
          ) : null}
          {state.status === 'error' ? <ErrorState code={state.code} onRetry={stats.retry} /> : null}
          {state.status === 'ready' ? (
            <>
              <StatsTiles stats={state.data} />
              {state.data.bookingsPerWeek.some((week) => week.count > 0) ? (
                <Card>
                  <WeeklyBars
                    title={t('admin.overview.chart.title')}
                    weeks={state.data.bookingsPerWeek}
                  />
                </Card>
              ) : (
                <EmptyState
                  icon="bar-chart-2"
                  title={t('admin.overview.chart.title')}
                  message={t('admin.overview.chart.empty')}
                />
              )}
            </>
          ) : null}
        </View>
      </AccountSection>
      <HistoryLink />
    </Screen>
  );
}
