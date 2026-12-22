import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { MonthBars } from '@/components/charts/MonthBars';
import { useEarnings } from '@/components/provider/useEarnings';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  SegmentedControl,
  StatTile,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import {
  EARNINGS_PERIODS,
  formatJobs,
  formatMillimes,
  hasNoActivity,
  type EarningsPeriod,
} from '@/lib/earnings';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Activité" of a provider (M22): the jobs done and the money earned today, this week, this month and in
// total, the average per job, and the last 6 months as bars. Data: GET /api/provider/earnings. It lives
// in (app)/ (not a tab), so the role is checked here: only a provider stays.
export default function ActivityScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <Activity />;
}

function Activity() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const [period, setPeriod] = useState<EarningsPeriod>('week');
  const earnings = useEarnings(period);

  const options = EARNINGS_PERIODS.map((value) => ({
    value,
    label: t(`activity.periods.${value}`),
  }));
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(homeHref(user)));
  const data = earnings.data;

  return (
    <Screen>
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('buttons.back')}
            hitSlop={spacing.sm}
            onPress={goBack}
            style={{
              width: minTouchTarget,
              height: minTouchTarget,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              marginStart: -spacing.md,
            }}
          >
            <Feather
              name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
              size={24}
              color={colors.text}
            />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={[typography.title, { color: colors.text, flex: 1 }]}
          >
            {t('activity.title')}
          </Text>
        </View>

        <SegmentedControl
          options={options}
          value={period}
          onChange={setPeriod}
          accessibilityLabel={t('activity.periodLabel')}
        />

        {earnings.loading ? <LoadingState variant="skeleton" rows={3} /> : null}
        {!earnings.loading && earnings.error && !data ? (
          <ErrorState onRetry={earnings.refresh} />
        ) : null}
        {!earnings.loading && data && hasNoActivity(data) ? (
          <EmptyState
            icon="bar-chart-2"
            title={t('activity.emptyTitle')}
            message={t('activity.emptyMessage')}
          />
        ) : null}
        {!earnings.loading && data && !hasNoActivity(data) ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <StatTile
                style={{ flex: 1 }}
                label={t('activity.jobs')}
                value={formatJobs(data.jobs)}
              />
              <StatTile
                style={{ flex: 1 }}
                label={t('activity.earned')}
                value={formatMillimes(data.totalMillimes)}
              />
            </View>
            <StatTile
              label={t('activity.average')}
              value={formatMillimes(data.averageMillimes)}
              delta={
                data.pricedJobs < data.jobs
                  ? t('activity.unpriced', { count: data.jobs - data.pricedJobs })
                  : undefined
              }
              deltaIcon="info"
            />
            <MonthBars months={data.months} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
