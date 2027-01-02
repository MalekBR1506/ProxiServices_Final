import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  I18nManager,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayJobsMap } from '@/components/provider/DayJobsMap';
import {
  dayMapTexts,
  dayText,
  directionsUrl,
  positionMessage,
  todayJobs,
  type DayJob,
  type DayMapTexts,
} from '@/components/provider/day-map';
import { useAgenda } from '@/components/provider/useAgenda';
import { useUserPosition } from '@/components/search/useUserPosition';
import { EmptyState, ErrorState, LoadingState, Screen, useToast } from '@/components/ui';
import { currentMonth } from '@/lib/agenda';
import { useAuth } from '@/lib/auth';
import { homeHref } from '@/lib/auth-routes';
import { useAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Ma journée" (R24): today's ACCEPTED and IN_PROGRESS jobs of the logged-in provider, in Tunis time, as
// numbered pins on a map and the same jobs in a numbered list. "Itinéraire" opens the maps app of the
// phone. The position of the provider is asked only when he taps "Ma position"; the screen works
// without it. Opened from the Calendrier tab. It lives in (app)/ like every screen that is not a tab, so
// the role is checked here: only a provider stays (the agenda route answers only to a provider anyway).
export default function DayMapScreen() {
  const { user } = useAuth();
  if (user?.role !== 'PROVIDER') return <Redirect href={homeHref(user)} />;
  return <DayMap />;
}

function DayMap() {
  const router = useRouter();
  const { colors, typography, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const locale = useAppLocale();
  const texts = dayMapTexts(locale);
  const [now] = useState(() => new Date());
  const agenda = useAgenda(currentMonth(now), texts.refreshFailed);
  const position = useUserPosition();

  const jobs = agenda.state.status === 'ready' ? todayJobs(agenda.state.data, now) : [];
  const message = positionMessage(position.status, texts);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/calendar'));

  const openDirections = async (job: DayJob) => {
    const url = directionsUrl(job, Platform.OS);
    if (url === null) return;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show(texts.openFailed, 'error');
    }
  };

  return (
    <Screen
      contentStyle={{ gap: spacing.lg }}
      refreshControl={
        <RefreshControl
          refreshing={agenda.refreshing}
          onRefresh={() => void agenda.refresh()}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.back}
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
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            {texts.title}
          </Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {agenda.state.status === 'ready'
              ? `${texts.today(dayText(now))} · ${texts.count(jobs.length)}`
              : texts.today(dayText(now))}
          </Text>
        </View>
      </View>

      {agenda.notice === null ? null : (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.small, { color: colors.textMuted }]}
        >
          {agenda.notice}
        </Text>
      )}

      {agenda.state.status === 'loading' ? <LoadingState label={texts.loading} /> : null}
      {agenda.state.status === 'error' ? (
        <ErrorState
          title={texts.errorTitle}
          message={agenda.state.message}
          onRetry={agenda.retry}
          retryLabel={texts.retry}
        />
      ) : null}
      {agenda.state.status === 'ready' && jobs.length === 0 ? (
        <EmptyState icon="map" title={texts.emptyTitle} message={texts.emptyMessage} />
      ) : null}
      {agenda.state.status === 'ready' && jobs.length > 0 ? (
        <View style={{ gap: spacing.lg }}>
          <DayJobsMap
            jobs={jobs}
            texts={texts}
            position={position}
            onDirections={(job) => void openDirections(job)}
          />
          {message === null ? null : (
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.small, { color: colors.textMuted }]}
            >
              {message}
            </Text>
          )}
          <Text accessibilityRole="header" style={[typography.bodyStrong, { color: colors.text }]}>
            {texts.listTitle}
          </Text>
          <View style={{ gap: spacing.md }}>
            {jobs.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                texts={texts}
                onDirections={() => void openDirections(job)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

// One job of the list: its number (the same as on the pin), the time, the client, the status, the
// address, "Pas de position sur la carte" when it has none, and "Itinéraire".
function JobRow({
  job,
  texts,
  onDirections,
}: Readonly<{ job: DayJob; texts: DayMapTexts; onDirections: () => void }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const inProgress = job.status === 'IN_PROGRESS';
  const canOpen = job.position !== null || job.address !== null;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.thumbnail,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.line,
      }}
    >
      <View
        accessible
        accessibilityLabel={texts.rowLabel(job)}
        style={{ flex: 1, flexDirection: 'row', gap: spacing.md }}
      >
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: inProgress ? colors.accent : colors.primary,
          }}
        >
          <Text
            style={[
              typography.bodyStrong,
              { color: inProgress ? colors.onAccent : colors.onPrimary },
            ]}
          >
            {job.number}
          </Text>
        </View>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {`${job.time} · ${job.clientName}`}
          </Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {inProgress ? texts.status.IN_PROGRESS : texts.status.ACCEPTED}
          </Text>
          <Text style={[typography.small, { color: colors.text }]}>
            {job.address ?? texts.noAddress}
          </Text>
          {job.position === null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Feather name="map-pin" size={14} color={colors.textMuted} />
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {texts.noPosition}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {canOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={texts.directionsLabel(job)}
          onPress={onDirections}
          style={{
            alignSelf: 'center',
            minHeight: minTouchTarget,
            minWidth: minTouchTarget,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            paddingHorizontal: spacing.md,
            borderRadius: radius.full,
            backgroundColor: colors.primary,
          }}
        >
          <Feather name="navigation" size={16} color={colors.onPrimary} />
          <Text style={[typography.small, { color: colors.onPrimary }]}>{texts.directions}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
