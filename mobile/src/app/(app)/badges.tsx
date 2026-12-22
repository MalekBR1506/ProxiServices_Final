import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { BadgeItem } from '@/components/badges/BadgeItem';
import { Card, ErrorState, LoadingState, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import {
  badgeSections,
  badgeText,
  howToEarn,
  MY_BADGES_PATH,
  progressText,
  providerStats,
  type AnyBadge,
  type I18nText,
  type MyBadges,
} from '@/lib/badges';
import { formatNumber } from '@/lib/format';
import { minTouchTarget, useTheme } from '@/lib/theme';
import { useApiGet } from '@/lib/useApi';

// "Mes badges" (GET /api/account/badges): the badges the user has, the ones still to earn with how to
// earn them, and for a provider the acceptance rate and the answer time of the last 90 days (no number
// below 5 answered requests, never "0 %"). It lives in (app)/ like every screen that is not a tab, so
// the role is checked here: an admin has no badges and goes home.
export default function BadgesScreen() {
  const { user } = useAuth();
  if (user === null || user.role === 'ADMIN') return <Redirect href={homeHref(user)} />;
  return <MyBadgesView back={user.role === 'PROVIDER' ? '/account' : '/profile'} />;
}

// `back`: the tab that has the "Mes badges" row, when there is no screen to go back to.
function MyBadgesView({ back }: Readonly<{ back: '/account' | '/profile' }>) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const { data, error, loading, refresh } = useApiGet<MyBadges>(MY_BADGES_PATH);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(back));
  const say = (text: I18nText) => t(text.key, text.params);
  const format = (value: number) => formatNumber(value);

  const section = (title: string, items: readonly AnyBadge[], earned: boolean, empty: string) => (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {title}
      </Text>
      {items.length === 0 ? (
        <Text style={[typography.body, { color: colors.textMuted }]}>{empty}</Text>
      ) : (
        items.map((badge) => {
          const progress = !earned && data ? progressText(badge.id, data, format) : null;
          return (
            <BadgeItem
              key={badge.id}
              id={badge.id}
              name={say(badgeText(badge))}
              status={t(earned ? 'badges.screen.earnedLabel' : 'badges.screen.toEarnLabel')}
              earned={earned}
              howTo={say(howToEarn(badge.id))}
              progress={progress ? say(progress) : null}
            />
          );
        })
      )}
    </View>
  );

  let body;
  if (data === null && loading) {
    body = <LoadingState variant="skeleton" rows={4} label={t('badges.screen.loading')} />;
  } else if (data === null || error) {
    body = <ErrorState title={t('badges.screen.errorTitle')} onRetry={refresh} />;
  } else {
    const { earned, toEarn } = badgeSections(data);
    body = (
      <>
        {data.role === 'PROVIDER' ? (
          <Card size="sm" testID="badges-stats">
            <View style={{ gap: spacing.xs }}>
              <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
                {t('badges.screen.stats')}
              </Text>
              {providerStats(data.progress, format).map((line) => (
                <Text key={line.key} style={[typography.body, { color: colors.textMuted }]}>
                  {say(line)}
                </Text>
              ))}
            </View>
          </Card>
        ) : null}
        {section(t('badges.screen.earned'), earned, true, t('badges.screen.noneEarned'))}
        {section(t('badges.screen.toEarn'), toEarn, false, t('badges.screen.allEarned'))}
      </>
    );
  }

  return (
    <Screen contentStyle={{ gap: spacing.lg }} testID="badges-screen">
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
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('badges.screen.title')}
        </Text>
      </View>
      {body}
    </Screen>
  );
}
